// Nov 28: whole lobby flow against an in-memory table. Run: npx tsx scripts/ka-link-lobby-flow-smoke.mjs
import assert from 'node:assert/strict';
process.env.LIVEKIT_URL = 'ws://127.0.0.1:9';
process.env.LIVEKIT_API_KEY = 'key';
process.env.LIVEKIT_API_SECRET = 's'.repeat(40);
const m = await import('../api/_utils/kaLinkLobbyHandler.ts');
const H = m.handleLobbyGuest ? m : m.default;

const CH = '3f2a1c4e-0000-4000-8000-00000000abcd';
const MOD = '9ef7b400-7092-40a0-8ad2-d1dabfac2e81';
const MG = '3f2a1c4e-0000-4000-8000-0000000000aa';
const SECRET_ROOM = '3f2a1c4e-0000-4000-8000-0000000000bb';
const tables = { chat_channels: [{ id: CH, name: 'Upper Room', visibility: 'private' }, { id: MG, name: 'Morning Glory', visibility: 'open' }, { id: SECRET_ROOM, name: 'Leaders', visibility: 'leadership' }], ka_link_lobby: [] };

function q(table) {
  const st = { filters: [], op: 'select', patch: null, rows: null, head: false };
  const rows = () => tables[table].filter((r) => st.filters.every((f) => f(r)));
  const api = {
    select(_c, opts) { if (st.op === 'select') st.head = Boolean(opts?.head); st.selectAfter = st.op !== 'select'; return api; },
    insert(list) { st.op = 'insert'; st.rows = list.map((r) => ({ id: crypto.randomUUID(), status: 'waiting', created_at: new Date().toISOString(), last_seen_at: new Date().toISOString(), ...r })); return api; },
    update(p) { st.op = 'update'; st.patch = p; return api; },
    eq(k, v) { st.filters.push((r) => r[k] === v); return api; },
    gte(k, v) { st.filters.push((r) => String(r[k]) >= v); return api; },
    in(k, vs) { st.filters.push((r) => vs.includes(r[k])); return api; },
    order() { return api; },
    limit() { return api; },
    maybeSingle() { return Promise.resolve({ data: rows()[0] || null, error: null }); },
    single() { return api.then((r) => ({ data: r.data[0], error: null })); },
    then(res, rej) {
      let out;
      if (st.op === 'insert') { tables[table].push(...st.rows); out = { data: st.rows, error: null }; }
      else if (st.op === 'update') { const hit = rows(); hit.forEach((r) => Object.assign(r, st.patch)); out = { data: hit, error: null }; }
      else out = st.head ? { count: rows().length, error: null } : { data: rows(), error: null };
      return Promise.resolve(out).then(res, rej);
    },
  };
  return api;
}
const supabase = { from: q };
function call(fn, ...args) {
  return new Promise((resolve) => {
    const res = { code: 0, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); } };
    fn(args[0], res, supabase, ...args.slice(1));
  });
}
const allowMod = { authUserId: MOD, assertModerator: async () => ({ ok: true }) };
const denyMod = { authUserId: MOD, assertModerator: async () => ({ ok: false, status: 403, error: 'Only Ka Link moderators can do that' }) };
let n = 0; const ok = (c, msg) => { assert.ok(c, msg); n += 1; console.log('  OK:', msg); };

let r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: CH } }, 'ka-link-lobby-invite', denyMod);
ok(r.code === 403, 'a member who is not a moderator cannot make invite links');
r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: CH } }, 'ka-link-lobby-invite', allowMod);
ok(r.code === 200 && r.body.invite, 'moderator gets an invite');
const invite = r.body.invite;
r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: SECRET_ROOM } }, 'ka-link-lobby-invite', allowMod);
ok(r.code === 403 && !r.body.invite, 'moderator cannot issue a guest invitation for a restricted channel');


r = await call(H.handleLobbyGuest, { method: 'POST', body: { channelId: CH, invite: invite + 'x', name: 'Mary K', phone: '0776410453' } }, 'ka-link-lobby-join');
ok(r.code === 403, 'a broken invite is refused');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { channelId: CH, invite, name: 'Mary K', phone: '0776 410 453' } }, 'ka-link-lobby-join');
ok(r.code === 201 && r.body.secret && r.body.roomName === 'Upper Room', 'visitor asks to join');
const ticket = r.body;
ok(!JSON.stringify(tables.ka_link_lobby).includes(ticket.secret), 'secret not stored');

r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: ticket.requestId, secret: 'wrong-secret-wrong-secret' } }, 'ka-link-lobby-status');
ok(r.code === 404, 'someone without the secret cannot check or take the place');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: ticket.requestId, secret: ticket.secret } }, 'ka-link-lobby-status');
ok(r.body.status === 'waiting' && !r.body.token, 'waiting visitor gets no pass');

r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: CH } }, 'ka-link-lobby-list', allowMod);
ok(r.body.waiting.length === 1 && r.body.waiting[0].name === 'Mary K' && r.body.waiting[0].phone === '0776410453', 'moderator sees name and phone');

r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: CH, requestId: ticket.requestId, decision: 'admit' } }, 'ka-link-lobby-decide', allowMod);
ok(r.code === 200 && r.body.entry.status === 'admitted', 'moderator lets them in');
r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: CH, requestId: ticket.requestId, decision: 'deny' } }, 'ka-link-lobby-decide', allowMod);
ok(r.code === 409, 'a second moderator tapping later gets "no longer waiting"');

r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: ticket.requestId, secret: ticket.secret } }, 'ka-link-lobby-status');
ok(r.body.status === 'admitted' && r.body.token && r.body.identity.startsWith('guest-'), 'admitted visitor gets a listening pass');
const claims = JSON.parse(Buffer.from(r.body.token.split('.')[1], 'base64url').toString());
ok(claims.video.canPublish === false && claims.name === 'Mary K (Visitor)', 'pass has no mic and says Visitor');

ok(tables.ka_link_lobby[0].guest_identity === r.body.identity, 'the pass identity is remembered for Remove');
await H.closeGuestLobbyPlace(supabase, CH, r.body.identity);
r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: ticket.requestId, secret: ticket.secret } }, 'ka-link-lobby-status');
ok(r.body.status === 'left' && !r.body.token, 'removed by a moderator: no new pass even if the phone asks again');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: ticket.requestId, secret: ticket.secret } }, 'ka-link-lobby-leave');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: ticket.requestId, secret: ticket.secret } }, 'ka-link-lobby-status');
ok(r.body.status === 'left' && !r.body.token, 'after leaving (or being removed) the old place cannot rejoin');
r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: CH } }, 'ka-link-lobby-list', allowMod);
ok(r.body.waiting.length === 0, 'lobby empty again');

// ---- Guest Lobby: permanent link, moderator approval ----
r = await call(H.handleLobbyMember, { method: 'POST', body: {} });
ok(r.code === 200 && r.body.guestCode, 'any member gets the guest link');
const code = r.body.guestCode;
r = await call(H.handleLobbyGuest, { method: 'POST', body: { guestCode: 'nope'.padEnd(24, 'x') } }, 'ka-link-guest-rooms');
ok(r.code === 403, 'a made-up guest link is refused');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { guestCode: code } }, 'ka-link-guest-rooms');
ok(r.code === 200 && r.body.rooms.map((x) => x.name).join() === 'Morning Glory', 'guests only see prayer gatherings (not leadership or other rooms)');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { guestCode: code, channelId: SECRET_ROOM, name: 'Paul', phone: '0700000000' } }, 'ka-link-lobby-join');
ok(r.code === 404, 'the guest link cannot open a leadership room');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { guestCode: code, channelId: CH, name: 'Paul', phone: '0700000000' } }, 'ka-link-lobby-join');
ok(r.code === 404, 'nor a room that is not a prayer gathering');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { guestCode: code, channelId: MG, name: 'Paul O', phone: '0700 000 000' } }, 'ka-link-lobby-join');
ok(r.code === 201 && r.body.roomName === 'Morning Glory', 'guest requests Morning Glory');
const g = r.body;
r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: g.requestId, secret: g.secret } }, 'ka-link-lobby-status');
ok(r.body.status === 'waiting' && !r.body.token, 'the permanent guest link does not bypass approval');
r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: MG, requestId: g.requestId, decision: 'admit' } }, 'ka-link-lobby-decide', allowMod);
ok(r.code === 200 && r.body.entry.status === 'admitted', 'moderator admits the Guest Lobby visitor');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: g.requestId, secret: g.secret } }, 'ka-link-lobby-status');
const gc = JSON.parse(Buffer.from(r.body.token.split('.')[1], 'base64url').toString());
ok(r.body.status === 'admitted' && gc.video.canSubscribe === true && gc.video.canPublish === false && gc.name === 'Paul O (Visitor)', 'admitted guest can receive video with publishing disabled');
r = await call(H.handleLobbyModerator, { method: 'POST', body: { channelId: MG } }, 'ka-link-lobby-list', allowMod);
ok(r.body.waiting.length === 0 && r.body.guests.length === 1 && r.body.guests[0].phone === '0700000000' && r.body.guests[0].identity.startsWith('guest-'), 'greeters see the guest’s name and phone');
await H.closeGuestLobbyPlace(supabase, MG, r.body.guests[0].identity);
r = await call(H.handleLobbyGuest, { method: 'POST', body: { requestId: g.requestId, secret: g.secret } }, 'ka-link-lobby-status');
ok(r.body.status === 'left' && !r.body.token, 'removed guests cannot come back on the same place');
console.log(`ka-link-lobby-flow-smoke: ${n} passed`);
