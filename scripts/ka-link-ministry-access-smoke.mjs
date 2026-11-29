import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
const access = await import('../api/_utils/communityChatSecurity.ts');
const fallback = await import('../api/_utils/huddleFallbackPass.ts');
const { canAccessChannel, canAccessChannelSync, listAccessibleChannels } = access.default ?? access;
const { signHuddleFallbackPass, verifyHuddleFallbackPass } = fallback.default ?? fallback;

const choir = { id: 'choir', name: 'Choir', type: 'public', visibility: 'open', participants: ['member'] };
const prayer = { id: 'prayer', name: 'Morning Glory', type: 'public', visibility: 'open' };
const dm = { id: 'dm', name: 'DM_member_other', type: 'private', visibility: 'dm', participants: ['member'] };
for (const userRole of ['APOSTLE', 'PASTOR', 'SUPER_ADMIN', 'ADMIN', 'ADMIN_STAFF']) {
  assert.equal(await canAccessChannel(choir, 'leader', { userRole }), true, userRole);
}
for (const userRole of ['MEMBER', 'FIRST_LADY', 'MINISTRY_LEADER', 'PENDING']) {
  assert.equal(canAccessChannelSync(choir, 'member', { isMember: true, userRole }), false, userRole);
}

function dbFor(userId, role, standing) {
  return {
    from(table) {
      if (table === 'chat_channels') return { select: () => ({ order: async () => ({ data: [choir, prayer, dm] }) }) };
      if (table === 'plcc_rights') return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ka_link_moderator: standing } }) }) }),
      };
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

const secret = 'test-secret';
const pass = signHuddleFallbackPass({ userId: 'member', channelId: choir.id }, secret);
assert.ok(verifyHuddleFallbackPass(pass, secret));
const [payload] = pass.split('.');
const oldSignature = createHmac('sha256', secret).update(payload).digest('base64url');
assert.equal(verifyHuddleFallbackPass(`${payload}.${oldSignature}`, secret), null);
console.log('Ka Link Ministry listing, role checks, prayer access, DMs and saved-pass refresh passed.');
