/**
 * Ka Link lobby (Nov 28 2026): people outside PLCC wait here until a moderator admits them.
 *
 * - A moderator shares a signed invite link for one prayer room (good for 24 hours).
 * - The visitor types a name and phone number and waits; no account, no password.
 * - The visitor's phone keeps a random secret for its request (only a hash is stored).
 * - Admitted visitors join listening only and may raise a hand; a moderator's
 *   "Let them speak" gives them the mic like anyone else. Unlocking mics or
 *   "unmute all" never hands a visitor the mic.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AccessToken } from 'livekit-server-sdk';
import { planVoiceAccessToken, type LiveKitServerConfig } from './livekitVoice.js';

export const KA_LINK_GUEST_PREFIX = 'guest-';
export const LOBBY_INVITE_TTL_MS = 24 * 60 * 60 * 1000;
/** A waiting visitor whose phone stopped checking for this long is no longer shown. */
export const LOBBY_STALE_MS = 2 * 60 * 1000;
export const LOBBY_MAX_WAITING = 60;
export const LOBBY_GUEST_TOKEN_TTL_S = 3 * 60 * 60;
/** Write last_seen_at at most this often per visitor (keeps the database quiet). */
export const LOBBY_SEEN_WRITE_MS = 30 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LobbyStatus = 'waiting' | 'admitted' | 'listening' | 'denied' | 'left';

export function isKaLinkGuestIdentity(identity: unknown): boolean {
  return typeof identity === 'string' && identity.startsWith(KA_LINK_GUEST_PREFIX);
}

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function inviteMac(secret: string, channelId: string, exp: number): string {
  return b64url(createHmac('sha256', secret).update(`ka-link-lobby-invite:v1:${channelId.toLowerCase()}:${exp}`).digest()).slice(0, 32);
}

/** Invite code for one prayer room: "<expiry>.<signature>". */
export function signLobbyInvite(secret: string, channelId: string, now = Date.now()): { invite: string; expiresAt: number } {
  if (!secret) throw new Error('lobby secret missing');
  const exp = now + LOBBY_INVITE_TTL_MS;
  return { invite: `${exp.toString(36)}.${inviteMac(secret, channelId, exp)}`, expiresAt: exp };
}

export function verifyLobbyInvite(secret: string, channelId: string, invite: unknown, now = Date.now()): 'ok' | 'expired' | 'invalid' {
  if (!secret || typeof invite !== 'string' || invite.length > 80 || !UUID_RE.test(channelId)) return 'invalid';
  const [expRaw, mac] = invite.split('.');
  const exp = parseInt(expRaw || '', 36);
  if (!Number.isFinite(exp) || !mac) return 'invalid';
  const want = Buffer.from(inviteMac(secret, channelId, exp));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return 'invalid';
  return exp < now ? 'expired' : 'ok';
}

export function hashLobbySecret(secret: string): string {
  return createHash('sha256').update(`ka-link-lobby:${secret}`).digest('hex');
}

export function newLobbySecret(): string {
  return b64url(randomBytes(24));
}

export function lobbySecretMatches(secret: unknown, storedHash: unknown): boolean {
  if (typeof secret !== 'string' || secret.length < 16 || secret.length > 64 || typeof storedHash !== 'string') return false;
  const a = Buffer.from(hashLobbySecret(secret));
  const b = Buffer.from(storedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Name and phone a visitor typed → clean values, or a sentence to show them. */
export function parseLobbyJoin(body: any):
  | { ok: true; channelId: string; invite: string; guestCode: string; name: string; phone: string }
  | { ok: false; error: string } {
  const channelId = String(body?.channelId || '').trim();
  const invite = String(body?.invite || '').trim();
  const name = String(body?.name || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim();
  const phoneRaw = String(body?.phone || '').trim();
  const digits = phoneRaw.replace(/[^\d]/g, '');
  const guestCode = String(body?.guestCode || '').trim().slice(0, 64);
  if (!UUID_RE.test(channelId) || (!invite && !guestCode)) return { ok: false, error: 'This invite link is not complete. Ask for a new one.' };
  if (name.length < 2 || name.length > 60) return { ok: false, error: 'Please type your name.' };
  if (digits.length < 7 || digits.length > 15 || /[^\d\s()+.-]/.test(phoneRaw)) {
    return { ok: false, error: 'Please type your phone number (with the country code if you are outside Uganda).' };
  }
  const phone = (phoneRaw.startsWith('+') ? '+' : '') + digits;
  return { ok: true, channelId, invite, guestCode, name, phone };
}

/** What a moderator sees for one waiting visitor. */
export type LobbyEntryView = { id: string; name: string; phone: string; waitingSince: string; status: LobbyStatus };

export function lobbyEntryView(row: any): LobbyEntryView {
  return {
    id: String(row.id),
    name: String(row.name || '').slice(0, 60),
    phone: String(row.phone || '').slice(0, 20),
    waitingSince: String(row.created_at || ''),
    status: row.status as LobbyStatus,
  };
}

/** Waiting visitors whose phones are still checking in, oldest first. */
export function activeWaiting(rows: any[], now = Date.now()): any[] {
  return (rows || [])
    .filter((r) => r?.status === 'waiting')
    .filter((r) => now - Date.parse(String(r.last_seen_at || r.created_at || 0)) <= LOBBY_STALE_MS)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}

export function guestIdentityFor(requestId: string): string {
  return `${KA_LINK_GUEST_PREFIX}${String(requestId).replace(/-/g, '').slice(0, 16)}`;
}

/** Listening-only LiveKit pass for an admitted visitor (no mic until "Let them speak"). */
export async function mintGuestToken(
  config: LiveKitServerConfig,
  channelId: string,
  requestId: string,
  name: string
): Promise<{ token: string; url: string; roomName: string; expiresIn: number; identity: string }> {
  const identity = guestIdentityFor(requestId);
  const plan = planVoiceAccessToken({
    userId: identity,
    displayName: `${name.slice(0, 48)} (Visitor)`,
    channelId,
    canModerate: false,
    roomAdmin: false,
    allowMicrophone: false,
    ttlSeconds: LOBBY_GUEST_TOKEN_TTL_S,
  });
  const at = new AccessToken(config.apiKey, config.apiSecret, {
    identity: plan.identity,
    name: plan.name,
    ttl: plan.ttlSeconds,
    attributes: { 'plcc.role': 'member', 'plcc.guest': '1' },
  });
  at.addGrant(plan.grant);
  return { token: await at.toJwt(), url: config.url, roomName: plan.roomName, expiresIn: plan.ttlSeconds, identity };
}

/**
 * Guest Lobby (Nov 28 evening): one permanent link for the whole church. Guests choose a
 * live prayer gathering and listen at once; greeters let them speak. Change
 * KA_LINK_GUEST_LINK_VERSION to retire every link already shared.
 */
export function guestLobbyCode(secret: string, version = String(process.env.KA_LINK_GUEST_LINK_VERSION || '1')): string {
  if (!secret) return '';
  return b64url(createHmac('sha256', secret).update(`ka-link-guest-lobby:v1:${version}`).digest()).slice(0, 24);
}

export function guestLobbyCodeValid(secret: string, code: unknown): boolean {
  const want = guestLobbyCode(secret);
  if (!want || typeof code !== 'string' || code.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(code));
}

/** Prayer gatherings guests may join (Ka Link's Prayer tab names; not Intercessors). */
export const GUEST_GATHERINGS: Array<{ key: string; names: string[] }> = [
  { key: 'morning-glory', names: ['morning glory'] },
  { key: 'lunch-hour', names: ['lunch hour', 'lunch hour prayer', 'lunchtime prayer'] },
  { key: 'midnight-watch', names: ['midnight watch', 'midnight prayer'] },
  { key: 'upper-room', names: ['upper room', 'the upper room'] },
];

export function guestGatheringKey(roomName: unknown): string | null {
  const n = String(roomName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return GUEST_GATHERINGS.find((g) => g.names.includes(n))?.key ?? null;
}

export const KA_LINK_LOBBY_SQL = `
create table if not exists public.ka_link_lobby (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null,
  name text not null,
  phone text not null,
  status text not null default 'waiting' check (status in ('waiting','admitted','listening','denied','left')),
  secret_hash text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
create index if not exists ka_link_lobby_channel_status on public.ka_link_lobby (channel_id, status, created_at);
alter table public.ka_link_lobby enable row level security;
`;
