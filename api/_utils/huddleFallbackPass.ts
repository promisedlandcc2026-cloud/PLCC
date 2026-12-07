/**
 * Short-lived permission to open a LiveKit huddle when Supabase cannot be reached.
 * Issued only after a successful Vault check. The signature uses the LiveKit API
 * secret, which never leaves the server.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { isHuddleSessionModerator } from './huddleModeration.js';
import {
  applyVoiceHuddleModAction,
  ensureVoiceRoom,
  getLiveKitServerConfig,
  mintLiveKitAccessToken,
  resolveVoiceCanModerate,
  readHuddleStage,
  listVoiceRoomParticipantCount,
} from './livekitVoice.js';
import { combineHuddleOccupancy, decideHuddleEntry } from './huddleStartPolicy.js';
import { countDailyRoomParticipants, getDailyApiKey, mintDailyMeetingToken } from './dailyVoice.js';
import { huddleMicAllowed, huddleUserBlocked } from './huddleStage.js';

export const HUDDLE_FALLBACK_TTL_SECONDS = 12 * 60 * 60;

export type HuddleFallbackClaims = {
  userId: string;
  channelId: string;
  displayName: string;
  canModerate: boolean;
  channelCanModerate: boolean;
  /** May open an empty huddle. Passes issued before this field existed read as false (join only). */
  canStart: boolean;
  exp: number;
};

function b64url(value: Buffer | string): string {
  return Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromB64url(value: string): Buffer {
  const pad = value.length % 4 === 0 ? '' : '='.repeat(4 - (value.length % 4));
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

function signPayload(payload: string, secret: string): string {
  // Refresh saved passes issued before the Intercessors room became roster-only.
  return b64url(createHmac('sha256', secret).update('ka-link-channel-access:v3:').update(payload).digest());
}

export function signHuddleFallbackPass(
  input: Omit<HuddleFallbackClaims, 'exp' | 'canStart'> & { exp?: number; canStart?: boolean },
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): string | null {
  const userId = String(input.userId || '').trim();
  const channelId = String(input.channelId || '').trim();
  const key = String(secret || '').trim();
  if (!userId || !channelId || !key) return null;
  const claims: HuddleFallbackClaims = {
    userId,
    channelId,
    displayName: String(input.displayName || '').trim().slice(0, 80) || 'Member',
    canModerate: Boolean(input.canModerate),
    channelCanModerate: Boolean(input.channelCanModerate),
    canStart: input.canStart === true,
    exp: input.exp ?? nowSeconds + HUDDLE_FALLBACK_TTL_SECONDS,
  };
  const payload = b64url(JSON.stringify(claims));
  return `${payload}.${signPayload(payload, key)}`;
}

export function verifyHuddleFallbackPass(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): HuddleFallbackClaims | null {
  const key = String(secret || '').trim();
  const raw = String(token || '').trim();
  const dot = raw.indexOf('.');
  if (!key || dot <= 0) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = signPayload(payload, key);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(fromB64url(payload).toString('utf8')) as HuddleFallbackClaims;
    const userId = String(parsed?.userId || '').trim();
    const channelId = String(parsed?.channelId || '').trim();
    const exp = Number(parsed?.exp);
    if (!userId || !channelId || !Number.isFinite(exp) || exp <= nowSeconds) return null;
    return {
      userId,
      channelId,
      displayName: String(parsed.displayName || '').trim().slice(0, 80) || 'Member',
      canModerate: Boolean(parsed.canModerate),
      channelCanModerate: Boolean(parsed.channelCanModerate),
      canStart: (parsed as any).canStart === true,
      exp,
    };
  } catch {
    return null;
  }
}

export type FallbackLine = 'livekit' | 'daily';

/**
 * Pure (Nov 28, 2026 backup-line test): which line to open while the database is
 * down. The shared "which line is this room on" record lives in the database, so
 * it can't be read. Follow the people instead: if the backup line (Daily) has
 * people and LiveKit has none, join them on Daily. A phone that already knows
 * which line it needs (LiveKit refused it: out of minutes) asks for it directly.
 */
export function decideFallbackLine(
  requested: FallbackLine | null,
  counts: { livekit: number | null; daily: number | null },
  dailyConfigured: boolean
): FallbackLine {
  if (requested) return requested;
  if (dailyConfigured && (counts.daily ?? 0) > 0 && !((counts.livekit ?? 0) > 0)) return 'daily';
  return 'livekit';
}

/** Who is on each line right now — LiveKit and Daily only, never the database. */
async function readLineCounts(channelId: string): Promise<{ livekit: number | null; daily: number | null }> {
  const lk = getLiveKitServerConfig();
  const dailyKey = getDailyApiKey();
  const [livekit, daily] = await Promise.all([
    lk ? listVoiceRoomParticipantCount(lk, channelId).then((r) => r.participantCount, () => null) : Promise.resolve(null),
    dailyKey ? countDailyRoomParticipants(dailyKey, channelId).catch(() => null) : Promise.resolve(null),
  ]);
  return { livekit, daily };
}

/**
 * Mint a token from a previously saved pass — LiveKit, or (Nov 28) the Daily
 * backup line. Does not call Supabase.
 */
export async function handleVoiceTokenFallback(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const lk = getLiveKitServerConfig();
  if (!lk) {
    return res.status(503).json({ ok: false, error: 'Voice Ka Links are not configured yet', configured: false });
  }
  const channelId = String(req.body?.channelId || req.body?.channel_id || '').trim();
  const claims = verifyHuddleFallbackPass(String(req.body?.fallbackPass || ''), lk.apiSecret);
  if (!claims || claims.channelId !== channelId) {
    return res.status(401).json({
      ok: false,
      error: 'Saved Ka Link permission expired. Try again after the church database is back.',
    });
  }

  const rawLine = String(req.body?.line || '').trim().toLowerCase();
  if (rawLine && rawLine !== 'livekit' && rawLine !== 'daily') {
    return res.status(400).json({ ok: false, error: 'Choose a Ka Link line.' });
  }
  const counts = await readLineCounts(channelId);
  // Outage path must not bypass the start rule: a join-only pass can't open an empty room.
  const entry = decideHuddleEntry({
    isLive: combineHuddleOccupancy([counts.livekit, counts.daily]),
    canStart: claims.canStart,
  });
  if (entry.ok === false) {
    return res.status(entry.status).json({ ok: false, code: entry.code, error: entry.error, canStart: false });
  }

  const dailyKey = getDailyApiKey();
  const line = decideFallbackLine((rawLine || null) as FallbackLine | null, counts, Boolean(dailyKey));
  if (line === 'daily') {
    if (!dailyKey) {
      return res.status(503).json({ ok: false, error: 'Backup Ka Link audio is not configured yet.', configured: false });
    }
    try {
      const minted = await mintDailyMeetingToken(dailyKey, channelId, claims.displayName);
      return res.status(200).json({
        ok: true,
        fallback: true,
        provider: 'daily',
        token: minted.token,
        url: minted.url,
        roomName: minted.roomName,
        expiresIn: minted.expiresIn,
        channelId,
      });
    } catch (err: any) {
      console.warn('[voice-token-fallback] daily', err?.detail || err?.message || err);
      return res.status(502).json({ ok: false, error: 'Backup Ka Link audio is unavailable right now.' });
    }
  }

  try {
    await ensureVoiceRoom(lk, channelId);
    // Same Phase 2 rules as the normal path: blocked stay out, mic lock applies.
    const stageNow = await readHuddleStage(lk, channelId).catch(() => null);
    if (stageNow && huddleUserBlocked(stageNow.stage, claims.userId)) {
      return res.status(403).json({ ok: false, code: 'HUDDLE_BLOCKED', error: 'A moderator removed you from this Ka Link.' });
    }
    let session = await resolveVoiceCanModerate(lk, channelId, claims.userId, claims.channelCanModerate);
    if (!session.roles.hostId) {
      const claimed = await applyVoiceHuddleModAction(lk, {
        channelId,
        actorId: claims.userId,
        action: 'claim',
        channelCanModerate: claims.channelCanModerate,
      });
      if (claimed.ok) {
        session = { canModerate: claimed.canModerate, roles: claimed.roles };
      }
    }
    const canModerate = session.canModerate;
    const minted = await mintLiveKitAccessToken(lk, {
      userId: claims.userId,
      displayName: claims.displayName,
      channelId,
      canModerate,
      roomAdmin: isHuddleSessionModerator(session.roles, claims.userId),
      allowMicrophone: stageNow
        ? huddleMicAllowed({ stage: stageNow.stage, userId: claims.userId, isModerator: canModerate })
        : true,
    });
    return res.status(200).json({
      ok: true,
      fallback: true,
      token: minted.token,
      url: minted.url,
      roomName: minted.roomName,
      expiresIn: minted.expiresIn,
      canModerate,
      canStart: claims.canStart,
      channelCanModerate: claims.channelCanModerate,
      hostId: session.roles.hostId,
      coHostIds: session.roles.coHostIds,
      channelId,
    });
  } catch (err: any) {
    console.warn('[voice-token-fallback]', err?.message || err);
    return res.status(502).json({ ok: false, error: 'Could not open the Ka Link while the church database is down.' });
  }
}
