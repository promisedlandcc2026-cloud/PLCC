import { createHmac, timingSafeEqual } from 'node:crypto';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchChannel, isDepartmentKaLinkHead, isDepartmentKaLinkRoom, isMinistryOversightRole, ministryRoomAccess } from './communityChatSecurity.js';
import { getLiveKitServerConfig, isVoiceRoomFull, readHuddleStage, planVoiceAccessToken, voiceRoomNameForChannel } from './livekitVoice.js';
import { huddleUserBlocked } from './huddleStage.js';
import { isBlockedRole } from './departments/access.js';


type Scope = 'call' | 'room';
type Claims = { department: string; channel: string; by: string; scope: Scope; sid?: string; recipient?: string; departmentOnly?: boolean; exp: number };
const UUID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const mac = (secret: string, data: string) => createHmac('sha256', secret).update('department-invite:' + data).digest();
type CallConfig = NonNullable<ReturnType<typeof getLiveKitServerConfig>>;

async function liveRoom(config: CallConfig, channelId: string) {
  const svc = new RoomServiceClient(config.url.replace(/^ws/, 'http'), config.apiKey, config.apiSecret);
  const name = voiceRoomNameForChannel(channelId);
  const [room] = await svc.listRooms([name]);
  return room?.numParticipants ? room : null;
}

function readInvite(secret: string, raw: unknown): Claims | null {
  if (typeof raw !== 'string' || raw.length > 1200) return null;
  const [payload, signature, extra] = raw.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  const actual = Buffer.from(signature, 'base64url');
  const expected = mac(secret, payload);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Claims;
    return Number.isFinite(claims.exp) && claims.exp > Date.now() ? claims : null;
  } catch {
    return null;
  }
}

export async function handleDepartmentKaLinkInvite(
  supabase: SupabaseClient, body: Record<string, unknown>, userId: string, role: string | null, res: any
) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status: number, error: string) => res.status(status).json({ ok: false, error });
  if (isBlockedRole(role)) return fail(403, 'Sign in with an approved PLCC account.');
  const config = getLiveKitServerConfig();
  const secret = process.env.KA_LINK_LOBBY_SECRET || config?.apiSecret;
  if (!secret) return fail(503, 'Ka Link invitations are unavailable.');

  const redeem = body.action === 'redeem';
  const claims = redeem ? readInvite(secret, body.invite) : null;
  if (redeem && !claims) return fail(403, 'This invitation has expired or is invalid.');
  const channelId = !redeem && body.action === 'create' ? body.channelId : undefined;
  const departmentOnly = channelId !== undefined || claims?.departmentOnly === true;
  const requestedDepartment = claims?.department || String(body.departmentId || '');
  if (channelId !== undefined && (typeof channelId !== 'string' || !UUID.test(channelId) || body.scope !== 'call')) {
    return fail(400, 'Choose a ministry channel for the live call.');
  }
  if (channelId === undefined && !UUID.test(requestedDepartment)) return fail(400, 'Choose a department.');
  const query = supabase.from('departments').select('id, ka_link_channel_id, name').eq('is_active', true);
  const { data: link, error } = await (typeof channelId === 'string'
    ? query.eq('ka_link_channel_id', channelId)
    : query.eq('id', requestedDepartment)).maybeSingle();
  if (error) return fail(503, 'Department invitations are unavailable.');
  const department = link?.id;
  if (!department) return fail(404, 'This department room is no longer linked.');
  const channel = link?.ka_link_channel_id ? await fetchChannel(supabase, link.ka_link_channel_id) : null;
  if (!channel || !isDepartmentKaLinkRoom(channel) || (claims && claims.channel !== channel.id)) {
    return fail(404, 'This department room is no longer linked.');
  }

  const by = claims?.by || userId;
  const { data: issuer } = await supabase.from('users').select('role').eq('id', by).maybeSingle();
  // The department's Head / Assistant Head invite their own members; church leadership may
  // also issue invitations, and only theirs can bring in someone from outside the department.
  const issuerIsLeadership = Boolean(issuer) && isMinistryOversightRole(issuer!.role);
  if (!issuer || (!issuerIsLeadership && !await isDepartmentKaLinkHead(supabase, channel, by, issuer.role))) {
    return fail(403, 'Only the department Head, Assistant Head or church leadership can issue this invitation.');
  }
  const scope = claims?.scope || body.scope;
  if (scope !== 'room' && scope !== 'call') return fail(400, 'Choose a room or live-call invitation.');
  if (!redeem && body.action !== 'create') return fail(400, 'Invalid invitation action.');

  const recipient = redeem ? claims?.recipient : body.recipientUserId;
  if (recipient !== undefined) {
    if (scope !== 'call' || typeof recipient !== 'string' || !UUID.test(recipient)) {
      return fail(400, 'Choose a department member for the live call.');
    }
    if (redeem && recipient !== userId) return fail(403, 'This invitation is for another member.');
    const [membership, account] = await Promise.all([
      supabase.from('department_members').select('user_id').eq('department_id', department).eq('user_id', recipient).maybeSingle(),
      supabase.from('users').select('role').eq('id', recipient).maybeSingle(),
    ]);
    if (membership.error || account.error) return fail(503, 'Could not verify the invited member.');
    if (!membership.data || isBlockedRole(account.data?.role)) {
      return fail(403, 'The invitee must be an approved member of this department.');
    }
  }

  let sid: string | undefined;
  if (scope === 'call') {
    if (!config) return fail(503, 'Live Ka Link is unavailable.');
    const room = await liveRoom(config, channel.id);
    if (!room?.sid || (claims && claims.sid !== room.sid)) return fail(409, 'This Ka Link call is no longer live.');
    sid = room.sid;
  }
  if (!redeem) {
    const exp = Date.now() + (scope === 'call' ? 15 * 60_000 : 24 * 60 * 60_000);
    const payload = Buffer.from(JSON.stringify({ department, channel: channel.id, by, scope, sid, recipient, departmentOnly, exp })).toString('base64url');
    return res.status(200).json({ ok: true, invite: `${payload}.${mac(secret, payload).toString('base64url')}` });
  }
  // Ministry privacy: a Head's invitation only works for members of that department.
  let redeemerIsMember = false;
  if (redeem) {
    const { data: me } = await supabase.from('users').select('role').eq('id', userId).maybeSingle();
    const { data: membership } = await supabase.from('department_members').select('user_id')
      .eq('department_id', department).eq('user_id', userId).maybeSingle();
    if (departmentOnly && !membership) return fail(403, 'This invitation is for members of this department.');
    redeemerIsMember = Boolean(membership) || isMinistryOversightRole(me?.role);
    if (!redeemerIsMember && !issuerIsLeadership) {
      const name = String((link as any)?.name || 'this department');
      return fail(403, `This Ka Link is for members of ${name}. Ask the department Head to add you, or ask church leadership for access.`);
    }
  }
  const mode = ministryRoomAccess(channel);
  if (mode === 'department' && !redeemerIsMember) {
    return fail(403, 'This room is limited to its department members.');
  }
  if (scope === 'room') {
    // Members already have access (from the department list), so nothing to store.
    if (redeemerIsMember && mode !== 'locked') return res.status(200).json({ ok: true, scope, channelId: channel.id });
    const { error: grantError } = await supabase.from('ka_link_department_room_grants')
      .upsert({ department_id: department, channel_id: channel.id, user_id: userId }, { ignoreDuplicates: true });
    if (grantError) return fail(503, 'Room invitations are unavailable.');
    return res.status(200).json({ ok: true, scope, channelId: channel.id });
  }

  const { isMemberBlocked } = await import('./memberConduct.js');
  if (!config || await isMemberBlocked(supabase, userId)) return fail(403, 'This account cannot join the call.');
  const stage = await readHuddleStage(config, channel.id);
  if (!stage || huddleUserBlocked(stage.stage, userId)) return fail(403, 'This account cannot join the call.');
  if ((await isVoiceRoomFull(config, channel.id, userId)).full) return fail(409, 'This Ka Link call is full.');
  if ((await liveRoom(config, channel.id))?.sid !== sid) return fail(409, 'This Ka Link call is no longer live.');
  const { data: member } = await supabase.from('users').select('name').eq('id', userId).maybeSingle();
  const plan = planVoiceAccessToken({
    channelId: channel.id, userId, displayName: member?.name || 'Member',
    canModerate: false, roomAdmin: false, allowMicrophone: false,
  });
  const token = new AccessToken(config.apiKey, config.apiSecret, { identity: userId, name: plan.name, ttl: 20 });
  token.addGrant({ ...plan.grant, canPublishData: false });
  return res.status(200).json({ ok: true, scope, token: await token.toJwt(), url: config.url, identity: userId, roomName: channel.name });
}
