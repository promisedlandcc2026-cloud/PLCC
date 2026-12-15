// Dec 11 2026 — ministry-based Ka Link access (department rooms).
// Run: npx tsx scripts/ka-link-department-rooms-smoke.mjs
import assert from 'node:assert/strict';

const security = await import('../api/_utils/communityChatSecurity.ts');
const startPolicy = await import('../api/_utils/huddleStartPolicy.ts');
const invites = await import('../api/_utils/departmentKaLinkInvites.ts');
const { isDepartmentKaLinkRoom, canSetMinistryRoomAccess, canAccessChannel, listAccessibleChannels, resolveMentionEligibleUserIds, isDepartmentKaLinkMember } = security.default ?? security;
const { resolveHuddleStartPermission } = startPolicy.default ?? startPolicy;
const { handleDepartmentKaLinkInvite } = invites.default ?? invites;

/* ── Tiny in-memory Supabase: enough of the query builder for these rules. ── */
function makeDb(seed) {
  const tables = JSON.parse(JSON.stringify(seed));
  const get = (row, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), row);
  const joinFor = (table, row) => {
    if ((table === 'department_members' || table === 'ka_link_department_room_grants') && row.department_id) {
      return { ...row, departments: (tables.departments || []).find((d) => d.id === row.department_id) || null };
    }
    return row;
  };
  return {
    tables,
    from(table) {
      const filters = [];
      let single = false;
      let insertRows = null;
      const run = () => {
        if (insertRows) {
          (tables[table] ||= []).push(...insertRows);
          return { data: single ? insertRows[0] : insertRows, error: null };
        }
        let rows = (tables[table] || []).map((r) => joinFor(table, r)).filter((r) => filters.every((f) => f(r)));
        return { data: single ? rows[0] ?? null : rows, error: null };
      };
      const q = {
        select: () => q,
        order: () => q,
        limit: () => q,
        eq: (k, v) => { filters.push((r) => get(r, k) === v); return q; },
        in: (k, vs) => { filters.push((r) => vs.includes(get(r, k))); return q; },
        is: (k, v) => { filters.push((r) => (get(r, k) ?? null) === v); return q; },
        not: (k, op, v) => { filters.push((r) => (get(r, k) ?? null) !== v); return q; },
        or: () => q,
        maybeSingle: async () => { single = true; return run(); },
        single: async () => { single = true; return run(); },
        upsert: (row) => { insertRows = [row]; return q; },
        insert: (row) => { insertRows = Array.isArray(row) ? row : [row]; return q; },
        then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
      };
      return q;
    },
  };
}

const MEDIA_ROOM = { id: '44444444-4444-4444-8444-444444444444', name: 'Media', type: 'private', visibility: 'ministry', created_by: 'admin' };
const WORSHIP_ROOM = { id: 'room-worship', name: 'Worship team', type: 'public', visibility: 'open', created_by: 'admin' };
const PRAYER = { id: 'prayer', name: 'Morning Glory', type: 'public', visibility: 'open' };
const seed = {
  users: [
    { id: 'derrick', role: 'MINISTRY_LEADER', name: 'Derrick' },
    { id: 'asst', role: 'MEMBER', name: 'Assistant' },
    { id: 'media-member', role: 'MEMBER', name: 'Media member' },
    { id: 'outsider', role: 'MEMBER', name: 'Outsider' },
    { id: 'barbie', role: 'MINISTRY_LEADER', name: 'Barbie' },
    { id: 'pastor', role: 'PASTOR', name: 'Pastor' },
    { id: 'admin', role: 'SUPER_ADMIN', name: 'Admin' },
  ],
  departments: [
    { id: '11111111-1111-4111-8111-111111111111', name: 'Media', is_active: true, ka_link_channel_id: MEDIA_ROOM.id },
    { id: '22222222-2222-4222-8222-222222222222', name: 'Worship', is_active: true, ka_link_channel_id: WORSHIP_ROOM.id },
  ],
  department_members: [
    { department_id: '11111111-1111-4111-8111-111111111111', user_id: 'derrick', dept_role: 'HEAD' },
    { department_id: '11111111-1111-4111-8111-111111111111', user_id: 'asst', dept_role: 'ASSISTANT_HEAD' },
    { department_id: '11111111-1111-4111-8111-111111111111', user_id: 'media-member', dept_role: 'MEMBER' },
    { department_id: '22222222-2222-4222-8222-222222222222', user_id: 'barbie', dept_role: 'HEAD' },
  ],
  ka_link_department_room_grants: [],
  chat_channels: [MEDIA_ROOM, WORSHIP_ROOM, PRAYER],
  chat_room_members: [],
  plcc_rights: [],
};
const roleOf = (db, id) => db.tables.users.find((u) => u.id === id)?.role ?? null;
const access = (db, room, id) => canAccessChannel(room, id, { supabase: db, userRole: roleOf(db, id) });
const listed = async (db, id) => (await listAccessibleChannels(db, id, roleOf(db, id))).map((c) => c.id);
const canStart = async (db, room, id) =>
  (await resolveHuddleStartPermission({ supabase: db, channel: room, userId: id, role: roleOf(db, id), membershipRole: null })).canStart;

let db = makeDb(seed);

// 3/4. Only members of the ministry get in; other ministries and ordinary members don't.
for (const id of ['derrick', 'asst', 'media-member']) {
  assert.equal(await access(db, MEDIA_ROOM, id), true, `${id} is in Media`);
  assert.ok((await listed(db, id)).includes(MEDIA_ROOM.id), `${id} sees the Media room`);
}
for (const id of ['outsider', 'barbie']) {
  assert.equal(await access(db, MEDIA_ROOM, id), false, `${id} is not in Media`);
  assert.ok(!(await listed(db, id)).includes(MEDIA_ROOM.id), `${id} doesn't see the Media room`);
}
assert.equal(await access(db, WORSHIP_ROOM, 'derrick'), false, 'Media head cannot enter Worship');
assert.equal(await access(db, WORSHIP_ROOM, 'barbie'), true, 'Worship head enters Worship');
assert.equal(await isDepartmentKaLinkMember(db, MEDIA_ROOM, 'media-member', 'MEMBER'), true);

// 5. Leadership keeps oversight.
assert.equal(await access(db, MEDIA_ROOM, 'pastor'), true);
assert.equal(await access(db, MEDIA_ROOM, 'admin'), true);

// 1. Head and Assistant Head start calls; ordinary members and outsiders can't.
assert.equal(await canStart(db, MEDIA_ROOM, 'derrick'), true, 'head starts');
assert.equal(await canStart(db, MEDIA_ROOM, 'asst'), true, 'assistant head starts');
assert.equal(await canStart(db, MEDIA_ROOM, 'media-member'), false, 'member only joins');
assert.equal(await canStart(db, WORSHIP_ROOM, 'derrick'), false, 'no starting another ministry’s call');

// Call-start notifications reach the department's members (and leadership), not outsiders.
const notify = await resolveMentionEligibleUserIds(db, MEDIA_ROOM, 'derrick');
assert.ok(notify.includes('media-member') && notify.includes('asst'), 'members notified');
assert.ok(!notify.includes('outsider') && !notify.includes('barbie'), 'outsiders not notified');

// 6. Removing someone from the department revokes access straight away.
db.tables.department_members = db.tables.department_members.filter((m) => m.user_id !== 'media-member');
assert.equal(await access(db, MEDIA_ROOM, 'media-member'), false, 'removed member loses access');
db.tables.department_members.push({ department_id: '11111111-1111-4111-8111-111111111111', user_id: 'outsider', dept_role: 'MEMBER' });
assert.equal(await access(db, MEDIA_ROOM, 'outsider'), true, 'added member gains access');

// 2. Invitations: a Head's link only works for that department's members.
process.env.KA_LINK_LOBBY_SECRET = 'smoke-secret';
db = makeDb(seed);
const call = async (body, userId) => {
  let status = 200;
  let json = null;
  const res = { setHeader() {}, status(s) { status = s; return res; }, json(j) { json = j; return res; } };
  await handleDepartmentKaLinkInvite(db, body, userId, roleOf(db, userId), res);
  return { status, json };
};
const headInvite = await call({ action: 'create', departmentId: '11111111-1111-4111-8111-111111111111', scope: 'room' }, 'derrick');
assert.equal(headInvite.status, 200, 'head creates an invite');
const asstInvite = await call({ action: 'create', departmentId: '11111111-1111-4111-8111-111111111111', scope: 'room' }, 'asst');
assert.equal(asstInvite.status, 200, 'assistant head creates an invite');
const memberInvite = await call({ action: 'create', departmentId: '11111111-1111-4111-8111-111111111111', scope: 'room' }, 'media-member');
assert.equal(memberInvite.status, 403, 'ordinary members cannot issue invites');
const barbieInvite = await call({ action: 'create', departmentId: '11111111-1111-4111-8111-111111111111', scope: 'room' }, 'barbie');
assert.equal(barbieInvite.status, 403, 'another ministry’s head cannot issue Media invites');

const okRedeem = await call({ action: 'redeem', invite: headInvite.json.invite }, 'media-member');
assert.equal(okRedeem.status, 200, 'member redeems');
assert.equal(db.tables.ka_link_department_room_grants.length, 0, 'members need no stored grant');
const blocked = await call({ action: 'redeem', invite: headInvite.json.invite }, 'outsider');
assert.equal(blocked.status, 403, 'outsider cannot use a head’s invite');
assert.match(blocked.json.error, /members of Media/);

// Church leadership may authorize someone from outside the department.
const adminInvite = await call({ action: 'create', departmentId: '11111111-1111-4111-8111-111111111111', scope: 'room' }, 'admin');
assert.equal(adminInvite.status, 200);
const authorized = await call({ action: 'redeem', invite: adminInvite.json.invite }, 'outsider');
assert.equal(authorized.status, 200, 'admin-authorized guest gets in');
assert.equal(db.tables.ka_link_department_room_grants.length, 1, 'authorized guest stored as a grant');
assert.equal(await access(db, MEDIA_ROOM, 'outsider'), true, 'authorized guest can open the room');

// A Head can invite a specific approved member of their own department to a live session.
const recipient = '33333333-3333-4333-8333-333333333333';
const departmentId = seed.departments[0].id;
db.tables.users.push({ id: recipient, role: 'MEMBER' });
const selectedMember = { department_id: departmentId, user_id: recipient, dept_role: 'MEMBER' };
db.tables.department_members.push(selectedMember);
const targeted = { action: 'create', departmentId, scope: 'call', recipientUserId: recipient };
const liveKitEnv = { LIVEKIT_URL: 'ws://localhost:7880', LIVEKIT_API_KEY: 'test-key', LIVEKIT_API_SECRET: 'test-secret' };
const originalEnv = Object.fromEntries(Object.keys(liveKitEnv).map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
let rooms = [{ sid: 'RM_test', name: 'awc-' + MEDIA_ROOM.id, numParticipants: 1 }];
Object.assign(process.env, liveKitEnv);
globalThis.fetch = async (url) => {
  assert.match(String(url), /^http:\/\/localhost:7880\/twirp\/livekit.RoomService\/List(Rooms|Participants)$/);
  return Response.json(String(url).endsWith('/ListRooms') ? { rooms } : { participants: [] });
};
try {
  assert.equal((await call({ ...targeted, recipientUserId: departmentId }, 'derrick')).status, 403);
  const channelInvite = { action: 'create', channelId: MEDIA_ROOM.id, scope: 'call' };
  assert.equal((await call(channelInvite, 'barbie')).status, 403, 'another department Head cannot invite from this channel');
  assert.equal((await call(channelInvite, 'media-member')).status, 403, 'ordinary members cannot create a channel invite');
  const channelLink = await call(channelInvite, 'derrick');
  assert.equal(channelLink.status, 200, 'Head can create the invite from the ministry channel');
  const redeemChannel = { action: 'redeem', invite: channelLink.json.invite };
  assert.equal((await call(redeemChannel, 'outsider')).status, 403, 'channel invite is limited to this department');
  assert.equal((await call(redeemChannel, recipient)).status, 200, 'department member can join from the channel invite');
  const { status, json } = await call(targeted, 'derrick');
  assert.equal(status, 200, 'Head can invite a roster member to the live call');
  const redeem = { action: 'redeem', invite: json.invite };
  assert.equal((await call(redeem, 'asst')).status, 403, 'forwarding the link does not transfer admission');
  const admitted = await call(redeem, recipient);
  assert.equal(admitted.status, 200, 'the selected member receives admission to the live call');
  assert.equal(admitted.json.identity, recipient);
  assert.ok(admitted.json.token);
  rooms = [{ ...rooms[0], sid: 'RM_restarted' }];
  assert.equal((await call(redeem, recipient)).status, 409, 'a replacement call does not accept the link');
  db.tables.department_members.pop();
  assert.equal((await call(redeem, recipient)).status, 403, 'roster removal revokes the targeted invite');
  const newDepartmentId = '55555555-5555-4555-8555-555555555555';
  const newChannel = { id: '66666666-6666-4666-8666-666666666666', name: 'Community Outreach', visibility: 'ministry' };
  db.tables.departments.push({ id: newDepartmentId, name: newChannel.name, is_active: true, ka_link_channel_id: newChannel.id });
  db.tables.chat_channels.push(newChannel);
  db.tables.department_members.push({ department_id: newDepartmentId, user_id: 'outsider', dept_role: 'HEAD' });
  rooms = [{ sid: 'RM_new_department', name: 'awc-' + newChannel.id, numParticipants: 1 }];
  assert.equal(await canStart(db, newChannel, 'outsider'), true, 'a newly linked department Head can start calls');
  assert.equal((await call({ ...channelInvite, channelId: newChannel.id }, 'outsider')).status, 200,
    'a newly linked department Head can invite without adding a hardcoded room');

} finally {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

console.log('Ka Link department rooms: member-only access, head/assistant start, revocation, notifications and member-only invites passed.');

// Changing the room policy updates both the directory and entry checks.
db = makeDb(seed);
const controlled = db.tables.chat_channels.find(room => room.id === MEDIA_ROOM.id);
db.tables.users.push({ id:'pending', role:'PENDING' });
assert.equal(canSetMinistryRoomAccess(controlled, 'SUPER_ADMIN'), true);
for (const role of ['ADMIN', 'PASTOR', 'APOSTLE', 'MEMBER']) {
  assert.equal(canSetMinistryRoomAccess(controlled, role), false);
}
assert.equal(canSetMinistryRoomAccess(PRAYER, 'SUPER_ADMIN'), false);
controlled.ministry_access = 'signed_in';
assert.equal(await access(db, controlled, 'outsider'), true);
assert.ok((await listed(db, 'outsider')).includes(controlled.id));
assert.equal(await access(db, controlled, 'pending'), false);
assert.equal(await canStart(db, controlled, 'outsider'), false);

controlled.ministry_access = 'locked';
assert.equal(await access(db, controlled, 'media-member'), false);
assert.ok(!(await listed(db, 'media-member')).includes(controlled.id));
assert.equal(await access(db, controlled, 'asst'), true);
assert.equal(await access(db, controlled, 'pastor'), true);
db.tables.chat_room_members.push({channel_id:controlled.id, user_id:'outsider', source:'manual', role:'member'});
assert.equal(await access(db, controlled, 'outsider'), true);
assert.ok((await listed(db, 'outsider')).includes(controlled.id));
assert.ok(!(await resolveMentionEligibleUserIds(db, controlled, '')).includes('media-member'));

controlled.ministry_access = 'department';
assert.equal(await access(db, controlled, 'media-member'), true);
assert.equal(await access(db, controlled, 'outsider'), false);
assert.ok(!(await listed(db, 'outsider')).includes(controlled.id));
assert.ok(!(await resolveMentionEligibleUserIds(db, controlled, '')).includes('outsider'));

const intercession = {id:'intercession-department',name:'Intercession',type:'public',visibility:'open'};
const intercessors = {id:'intercessors-prayer',name:'Intercessors',type:'public',visibility:'open'};
assert.equal(canSetMinistryRoomAccess(intercession, 'SUPER_ADMIN'), true);
assert.equal(canSetMinistryRoomAccess(intercessors, 'SUPER_ADMIN'), false);
assert.equal(await access(db, intercession, 'outsider'), true, 'legacy Intercession access is preserved');
assert.equal(await access(db, {...intercession,ministry_access:'locked'}, 'outsider'), false);
assert.equal(await access(db, {...intercessors,ministry_access:'signed_in'}, 'outsider'), false);

const welcome = {id:'welcome', name:'Welcome New Members', type:'private', visibility:'private'};
db.tables.chat_channels.push(welcome);
assert.equal(canSetMinistryRoomAccess(welcome, 'SUPER_ADMIN'), true);
assert.equal(canSetMinistryRoomAccess(welcome, 'ADMIN'), false);
assert.equal(await access(db, welcome, 'outsider'), false);
welcome.ministry_access = 'signed_in';
assert.equal(await access(db, welcome, 'outsider'), true);
assert.ok((await listed(db, 'outsider')).includes(welcome.id));
assert.equal(await access(db, welcome, 'pending'), false);

// A private group created in Ka Link can be linked through Canaan's room picker.
const privateMinistry = { ...MEDIA_ROOM, name: 'Ushering Ministry', visibility: 'private' };
assert.equal(isDepartmentKaLinkRoom(privateMinistry), true);
const privateDb = makeDb(seed);
assert.equal(await access(privateDb, privateMinistry, 'media-member'), true);
assert.equal(await canStart(privateDb, privateMinistry, 'derrick'), true);
assert.equal(await access(privateDb, privateMinistry, 'outsider'), false);
assert.equal(isDepartmentKaLinkRoom({ ...privateMinistry, visibility: 'dm' }), false);
assert.equal(isDepartmentKaLinkRoom({ ...privateMinistry, is_announcement: true }), false);
