import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
const access = await import('../api/_utils/communityChatSecurity.ts');
const team = await import('../api/_utils/kaLinkTeam.ts');
const { resolveKaLinkStart } = team.default ?? team;
const fallback = await import('../api/_utils/huddleFallbackPass.ts');
const { canAccessChannel, canAccessChannelSync, listAccessibleChannels } = access.default ?? access;
const { signHuddleFallbackPass, verifyHuddleFallbackPass } = fallback.default ?? fallback;

const intercessors = { id: 'intercessors', name: '# Intercessors', type: 'public', visibility: 'open', participants: ['member'] };
const choir = { id: 'choir', name: 'Choir', type: 'public', visibility: 'open', participants: ['member'] };
const prayer = { id: 'prayer', name: 'Morning Glory', type: 'public', visibility: 'open' };
const dm = { id: 'dm', name: 'DM_member_other', type: 'private', visibility: 'dm', participants: ['member'] };
for (const userRole of ['APOSTLE', 'PASTOR', 'SUPER_ADMIN', 'ADMIN', 'ADMIN_STAFF']) {
  assert.equal(await canAccessChannel(choir, 'leader', { userRole }), true, userRole);
}
for (const userRole of ['MEMBER', 'FIRST_LADY', 'MINISTRY_LEADER', 'PENDING']) {
  assert.equal(canAccessChannelSync(choir, 'member', { isMember: true, userRole }), false, userRole);
}

function dbFor(userId, role, standing, deptRole = null) {
  return {
    from(table) {
      if (table === 'chat_channels') return { select: () => ({ order: async () => ({ data: [choir, prayer, dm, intercessors] }) }) };
      if (table === 'plcc_rights') return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ka_link_moderator: standing } }) }) }),
      };
      if (table === 'ka_link_department_room_grants') {
        const query = { select: () => query, eq: () => query, then: (resolve) => resolve({ data: [] }) };
        return query;
      }
      if (table === 'ka_link_team') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { team_role: 'admin' } }) }) }) };
      if (table === 'department_members') {
        const filters = [];
        const query = {
          select: () => query,
          eq: (...args) => { filters.push(args); return query; },
          not: async () => ({ data: [] }),
          limit: async () => {
            assert.deepEqual(filters, [['user_id', userId], ['departments.slug', 'intercession'], ['departments.is_active', true], ['dept_role', 'HEAD']]);
            return { data: deptRole === 'HEAD' ? [{}] : [] };
          },
        };
        return query;
      }
      assert.equal(table, 'chat_room_members');
      const rows = [{ channel_id: choir.id, user_id: userId, role }];
      const query = {
        select: () => query,
        eq: (field, value) => {
          assert.ok(rows.some((row) => row[field] === value));
          return query;
        },
        maybeSingle: async () => ({ data: rows[0] }),
        then: (resolve) => resolve({ data: rows }),
      };
      return query;
    },
  };
}
for (const [membership, standing, allowed] of [
  ['member', false, false], ['moderator', false, true], ['member', true, true],
]) {
  const supabase = dbFor('member', membership, standing);
  assert.equal(await canAccessChannel(choir, 'member', { supabase, userRole: 'MEMBER' }), allowed);
  assert.deepEqual((await listAccessibleChannels(supabase, 'member', 'MEMBER')).map(({ id }) => id),
    allowed ? ['choir', 'prayer'] : ['prayer']);
}
assert.equal(await canAccessChannel(prayer, 'member'), true);
assert.equal(await canAccessChannel(dm, 'member'), true);

for (const [userRole, deptRole, allowed] of [
  ['SUPER_ADMIN', null, true], ['ADMIN', null, true], ['PASTOR', null, true], ['APOSTLE', null, true],
  ['MEMBER', 'HEAD', true], ['MEMBER', 'MEMBER', false], ['MEMBER', 'ASSISTANT_HEAD', false],
  ['ADMIN_STAFF', null, false], ['MINISTRY_LEADER', null, false],
  ['PENDING', 'HEAD', false], ['GUEST', 'HEAD', false],
]) {
  const supabase = dbFor('member', 'moderator', true, deptRole);
  assert.equal(await canAccessChannel(intercessors, 'member', { supabase, userRole }), allowed, userRole);
  const listed = await listAccessibleChannels(supabase, 'member', userRole);
  assert.equal(listed.some(({ id }) => id === intercessors.id), allowed, userRole);
  const start = await resolveKaLinkStart({ supabase, channelName: intercessors.name,
    userId: 'member', role: userRole, existingCanStart: true });
  assert.equal(start.canStart, allowed, userRole);
}
const secret = 'test-secret';
const pass = signHuddleFallbackPass({ userId: 'member', channelId: choir.id }, secret);
assert.ok(verifyHuddleFallbackPass(pass, secret));
const [payload] = pass.split('.');
const oldSignature = createHmac('sha256', secret).update(payload).digest('base64url');
assert.equal(verifyHuddleFallbackPass(`${payload}.${oldSignature}`, secret), null);
const previousSignature = createHmac('sha256', secret).update('ka-link-channel-access:v2:').update(payload).digest('base64url');
assert.equal(verifyHuddleFallbackPass(`${payload}.${previousSignature}`, secret), null);
console.log('Ka Link Ministry listing, role checks, prayer access, DMs and saved-pass refresh passed.');
