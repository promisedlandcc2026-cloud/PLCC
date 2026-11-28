// Nov 28: whole lobby flow against an in-memory table. Run: npx tsx scripts/ka-link-lobby-flow-smoke.mjs
import assert from 'node:assert/strict';
process.env.LIVEKIT_URL = 'ws://127.0.0.1:9';
process.env.LIVEKIT_API_KEY = 'key';
process.env.LIVEKIT_API_SECRET = 's'.repeat(40);
const m = await import('../api/_utils/kaLinkLobbyHandler.ts');
const H = m.handleLobbyGuest ? m : m.default;

const CH = '3f2a1c4e-0000-4000-8000-00000000abcd';
const MOD = '9ef7b400-7092-40a0-8ad2-d1dabfac2e81';
const tables = { chat_channels: [{ id: CH, name: 'Main Prayer Room', visibility: 'public' }], ka_link_lobby: [] };

function q(table) {
  const st = { filters: [], op: 'select', patch: null, rows: null, head: false };
  const rows = () => tables[table].filter((r) => st.filters.every((f) => f(r)));
  const api = {
    select(_c, opts) { if (st.op === 'select') st.head = Boolean(opts?.head); st.selectAfter = st.op !== 'select'; return api; },
    insert(list) { st.op = 'insert'; st.rows = list.map((r) => ({ id: crypto.randomUUID(), status: 'waiting', created_at: new Date().toISOString(), last_seen_at: new Date().toISOString(), ...r })); return api; },
    update(p) { st.op = 'update'; st.patch = p; return api; },
    eq(k, v) { st.filters.push((r) => r[k] === v); return api; },
    gte(k, v) { st.filters.push((r) => String(r[k]) >= v); return api; },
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

r = await call(H.handleLobbyGuest, { method: 'POST', body: { channelId: CH, invite: invite + 'x', name: 'Mary K', phone: '0776410453' } }, 'ka-link-lobby-join');
ok(r.code === 403, 'a broken invite is refused');
r = await call(H.handleLobbyGuest, { method: 'POST', body: { channelId: CH, invite, name: 'Mary K', phone: '0776 410 453' } }, 'ka-link-lobby-join');
ok(r.code === 201 && r.body.secret && r.body.roomName === 'Main Prayer Room', 'visitor asks to join');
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
console.log(`ka-link-lobby-flow-smoke: ${n} passed`);
