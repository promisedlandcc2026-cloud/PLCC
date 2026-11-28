/**
 * Ka Link lobby routes (see kaLinkLobby.ts).
 * Visitors (no sign-in):  ka-link-lobby-join, ka-link-lobby-status, ka-link-lobby-leave
 * Moderators (signed in): ka-link-lobby-invite, ka-link-lobby-list, ka-link-lobby-decide
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchChannel, normalizeVisibility } from './communityChatSecurity.js';
import { getLiveKitServerConfig, isVoiceRoomFull } from './livekitVoice.js';
import {
  LOBBY_MAX_WAITING,
  LOBBY_SEEN_WRITE_MS,
  activeWaiting,
  hashLobbySecret,
  guestIdentityFor,
  lobbyEntryView,
  lobbySecretMatches,
  mintGuestToken,
  newLobbySecret,
  parseLobbyJoin,
  signLobbyInvite,
  verifyLobbyInvite,
} from './kaLinkLobby.js';

export const LOBBY_GUEST_TYPES = new Set(['ka-link-lobby-join', 'ka-link-lobby-status', 'ka-link-lobby-leave']);
export const LOBBY_MODERATOR_TYPES = new Set(['ka-link-lobby-invite', 'ka-link-lobby-list', 'ka-link-lobby-decide']);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEEDS_SETUP = 'The Ka Link lobby is not set up yet. Please ask the church office.';

function lobbySecret(): string {
  const lk = getLiveKitServerConfig();
  return String(process.env.KA_LINK_LOBBY_SECRET || lk?.apiSecret || '');
}

function missingTable(error: any): boolean {
  const msg = String(error?.message || '');
  return error?.code === '42P01' || error?.code === 'PGRST205' || /ka_link_lobby/.test(msg) && /does not exist|schema cache/.test(msg);
}

async function roomName(supabase: SupabaseClient, channelId: string): Promise<string> {
  const channel = await fetchChannel(supabase, channelId);
  return String((channel as any)?.name || 'PLCC prayer room').slice(0, 80);
}

export async function handleLobbyGuest(req: any, res: any, supabase: SupabaseClient, chatType: string) {
  res.setHeader?.('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Only POST is supported.' });
  const body = req.body || {};

  if (chatType === 'ka-link-lobby-join') {
    const parsed = parseLobbyJoin(body);
    if (parsed.ok === false) return res.status(400).json({ ok: false, error: parsed.error });
    const check = verifyLobbyInvite(lobbySecret(), parsed.channelId, parsed.invite);
    if (check !== 'ok') {
      return res.status(403).json({
        ok: false,
        code: check === 'expired' ? 'invite_expired' : 'invite_invalid',
        error: check === 'expired' ? 'This invite link has expired. Ask the person who sent it for a new one.' : 'This invite link is not valid. Ask for a new one.',
      });
    }
    const channel = await fetchChannel(supabase, parsed.channelId);
    if (!channel || normalizeVisibility(channel) === 'dm') {
      return res.status(404).json({ ok: false, error: 'This prayer room was not found.' });
    }
    const { count, error: countError } = await supabase
      .from('ka_link_lobby')
      .select('id', { count: 'exact', head: true })
      .eq('channel_id', parsed.channelId)
      .eq('status', 'waiting')
      .gte('last_seen_at', new Date(Date.now() - 2 * 60 * 1000).toISOString());
    if (countError) {
      if (missingTable(countError)) return res.status(503).json({ ok: false, error: NEEDS_SETUP });
      throw countError;
    }
    if ((count || 0) >= LOBBY_MAX_WAITING) {
      return res.status(429).json({ ok: false, error: 'The waiting room is full right now. Please try again in a few minutes.' });
    }
    const secret = newLobbySecret();
    const { data, error } = await supabase
      .from('ka_link_lobby')
      .insert([{ channel_id: parsed.channelId, name: parsed.name, phone: parsed.phone, secret_hash: hashLobbySecret(secret) }])
      .select('id')
      .single();
    if (error) {
      if (missingTable(error)) return res.status(503).json({ ok: false, error: NEEDS_SETUP });
      throw error;
    }
    return res.status(201).json({ ok: true, requestId: data.id, secret, roomName: String((channel as any).name || 'PLCC prayer room').slice(0, 80) });
  }

  const requestId = String(body.requestId || '').trim();
  if (!UUID_RE.test(requestId)) return res.status(400).json({ ok: false, error: 'That request was not valid.' });
  const { data: row, error } = await supabase
    .from('ka_link_lobby')
    .select('id, channel_id, name, status, secret_hash, last_seen_at')
    .eq('id', requestId)
    .maybeSingle();
  if (error) {
    if (missingTable(error)) return res.status(503).json({ ok: false, error: NEEDS_SETUP });
    throw error;
  }
  if (!row || !lobbySecretMatches(body.secret, row.secret_hash)) {
    return res.status(404).json({ ok: false, error: 'We could not find your place in the waiting room. Please ask to join again.' });
  }

  if (chatType === 'ka-link-lobby-leave') {
    if (row.status === 'waiting' || row.status === 'admitted') {
      await supabase.from('ka_link_lobby').update({ status: 'left' }).eq('id', row.id);
    }
    return res.status(200).json({ ok: true, status: 'left' });
  }

  // ka-link-lobby-status
  if (row.status === 'waiting') {
    if (Date.now() - Date.parse(String(row.last_seen_at || 0)) > LOBBY_SEEN_WRITE_MS) {
      await supabase.from('ka_link_lobby').update({ last_seen_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'waiting');
    }
    return res.status(200).json({ ok: true, status: 'waiting' });
  }
  if (row.status !== 'admitted') return res.status(200).json({ ok: true, status: row.status });

  const lk = getLiveKitServerConfig();
  if (!lk) return res.status(503).json({ ok: false, error: 'The prayer room is not available right now.' });
  const pass = await mintGuestToken(lk, row.channel_id, row.id, row.name);
  const room = await isVoiceRoomFull(lk, row.channel_id, pass.identity);
  if (room.full) return res.status(200).json({ ok: true, status: 'full' });
  return res.status(200).json({
    ok: true,
    status: 'admitted',
    token: pass.token,
    url: pass.url,
    roomName: await roomName(supabase, row.channel_id),
    identity: pass.identity,
    expiresIn: pass.expiresIn,
  });
}

/** `assertModerator` is the same check as the other Ka Link moderator tools. */
export async function handleLobbyModerator(
  req: any,
  res: any,
  supabase: SupabaseClient,
  chatType: string,
  ctx: { authUserId: string; assertModerator: (channelId: string) => Promise<{ ok: true } | { ok: false; status: number; error: string }> }
) {
  res.setHeader?.('Cache-Control', 'no-store');
  const body = req.body || {};
  const channelId = String(body.channelId || req.query?.channelId || '').trim();
  if (!UUID_RE.test(channelId)) return res.status(400).json({ ok: false, error: 'channelId is required' });
  const gate = await ctx.assertModerator(channelId);
  if (gate.ok === false) return res.status(gate.status).json({ ok: false, error: gate.error });

  if (chatType === 'ka-link-lobby-invite') {
    const secret = lobbySecret();
    if (!secret) return res.status(503).json({ ok: false, error: 'The Ka Link lobby is not configured yet.' });
    const { invite, expiresAt } = signLobbyInvite(secret, channelId);
    return res.status(200).json({ ok: true, invite, expiresAt: new Date(expiresAt).toISOString() });
  }

  if (chatType === 'ka-link-lobby-list') {
    const { data, error } = await supabase
      .from('ka_link_lobby')
      .select('id, name, phone, status, created_at, last_seen_at')
      .eq('channel_id', channelId)
      .eq('status', 'waiting')
      .gte('created_at', new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString())
      .order('created_at', { ascending: true })
      .limit(100);
    if (error) {
      if (missingTable(error)) return res.status(200).json({ ok: true, waiting: [], needsSetup: true });
      throw error;
    }
    return res.status(200).json({ ok: true, waiting: activeWaiting(data || []).map(lobbyEntryView) });
  }

  // ka-link-lobby-decide
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Only POST is supported.' });
  const requestId = String(body.requestId || '').trim();
  const decision = String(body.decision || '').trim();
  if (!UUID_RE.test(requestId) || !['admit', 'deny'].includes(decision)) {
    return res.status(400).json({ ok: false, error: 'requestId and decision (admit or deny) are required' });
  }
  const { data, error } = await supabase
    .from('ka_link_lobby')
    .update({
      status: decision === 'admit' ? 'admitted' : 'denied',
      decided_at: new Date().toISOString(),
      decided_by: ctx.authUserId,
      ...(decision === 'admit' ? { guest_identity: guestIdentityFor(requestId) } : {}),
    })
    .eq('id', requestId)
    .eq('channel_id', channelId)
    .eq('status', 'waiting')
    .select('id, name, status');
  if (error) throw error;
  if (!data?.length) return res.status(409).json({ ok: false, error: 'That visitor is no longer waiting.' });
  return res.status(200).json({ ok: true, entry: { id: data[0].id, name: data[0].name, status: data[0].status } });
}

/** A moderator removed or blocked a visitor: their lobby place is closed, so they can't come back on it. */
export async function closeGuestLobbyPlace(supabase: SupabaseClient, channelId: string, identity: string): Promise<void> {
  if (!identity.startsWith('guest-')) return;
  const { error } = await supabase
    .from('ka_link_lobby')
    .update({ status: 'left' })
    .eq('channel_id', channelId)
    .eq('guest_identity', identity)
    .eq('status', 'admitted');
  if (error) console.warn('[ka-link-lobby] close place', error.message);
}
