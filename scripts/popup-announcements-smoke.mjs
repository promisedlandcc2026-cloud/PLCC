// Pop-up announcements (Dec 11 2026). Run: npx tsx scripts/popup-announcements-smoke.mjs
import assert from 'node:assert/strict';

const lib = await import('../lib/popupAnnouncements.ts');
const L = lib.default ?? lib;

// Church time: Dec 31 2026 22:00 Kampala = 19:00 UTC.
assert.equal(L.churchTimeToIso('2026-12-31', '22:00'), '2026-12-31T19:00:00.000Z');
assert.deepEqual(L.isoToChurchTime('2026-12-31T19:00:00.000Z'), { date: '2026-12-31', time: '22:00' });
const END = L.churchTimeToIso('2026-12-31', '22:00');
const p = { starts_at: '2026-12-11T00:00:00.000Z', ends_at: END, ended_at: null, platforms: ['canaan', 'kalink', 'tribes', 'website'], audience_department_id: null };
assert.equal(L.popupLive(p, Date.parse('2026-12-31T18:59:59Z')), true, 'live one second before 10 PM');
assert.equal(L.popupLive(p, Date.parse('2026-12-31T19:00:00Z')), false, 'off at 10 PM church time');
assert.equal(L.popupLive({ ...p, ended_at: '2026-12-20T00:00:00Z' }, Date.parse('2026-12-21T00:00:00Z')), false, 'ended early');

// Who sees it.
const at = Date.parse('2026-12-15T10:00:00Z');
assert.equal(L.popupForViewer(p, { signedIn: false, departmentIds: [], platform: 'website' }, at), true, 'website visitor sees church-wide');
assert.equal(L.popupForViewer(p, { signedIn: true, departmentIds: [], platform: 'kalink' }, at), true);
assert.equal(L.popupForViewer({ ...p, platforms: ['canaan'] }, { signedIn: true, departmentIds: [], platform: 'tribes' }, at), false, 'only chosen apps');
const dept = { ...p, platforms: ['canaan', 'kalink', 'tribes'], audience_department_id: 'D1' };
assert.equal(L.popupForViewer(dept, { signedIn: true, departmentIds: ['D1'], platform: 'tribes' }, at), true, 'department member sees it');
assert.equal(L.popupForViewer(dept, { signedIn: true, departmentIds: ['D2'], platform: 'tribes' }, at), false, 'other departments don’t');
assert.equal(L.popupForViewer(dept, { signedIn: false, departmentIds: [], platform: 'tribes' }, at), false, 'signed-out people don’t');

// Who may publish to whom.
const D1 = '11111111-1111-4111-8111-111111111111';
assert.equal(L.canPublishTo({ role: 'MEMBER', inAdministration: false, leadsDepartmentIds: [D1], audience: { kind: 'department', departmentId: D1 } }), true, 'head → own department');
assert.equal(L.canPublishTo({ role: 'MEMBER', inAdministration: false, leadsDepartmentIds: [D1], audience: { kind: 'everyone' } }), false, 'head ✗ whole church');
assert.equal(L.canPublishTo({ role: 'MINISTRY_LEADER', inAdministration: false, leadsDepartmentIds: [], audience: { kind: 'department', departmentId: D1 } }), false, 'not their department');
assert.equal(L.canPublishTo({ role: 'MEMBER', inAdministration: true, leadsDepartmentIds: [], audience: { kind: 'everyone' } }), true, 'Administration dept → whole church');
for (const role of ['PASTOR', 'SUPER_ADMIN', 'ADMIN', 'ADMIN_STAFF', 'SECRETARY', 'APOSTLE']) {
  assert.equal(L.canPublishTo({ role, inAdministration: false, leadsDepartmentIds: [], audience: { kind: 'everyone' } }), true, role);
}

// Input checks.
const now = Date.parse('2026-12-11T10:00:00Z');
const good = { title: 'URGENT: VOLUNTEERS NEEDED!', body: 'We urgently need volunteers across all departments.', audience: { kind: 'everyone' }, platforms: ['canaan', 'website'], startsAt: '2026-12-11T09:00:00Z', endsAt: END, volunteerForm: true };
const ok = L.cleanPopupInput(good, now);
assert.equal(ok.ok, true);
assert.equal(ok.value.mustAnswer, true, 'must answer by default');
assert.equal(L.cleanPopupInput({ ...good, endsAt: '2026-12-10T00:00:00Z' }, now).ok, false, 'end in the past');
assert.equal(L.cleanPopupInput({ ...good, platforms: [] }, now).ok, false, 'needs an app');
assert.equal(L.cleanPopupInput({ ...good, audience: { kind: 'department', departmentId: D1 }, platforms: ['website'] }, now).ok, false, 'department ✗ website');
assert.equal(L.cleanVolunteerForm({ name: 'Grace', phone: '+256 780 914274', departments: ['Ushering'] }).ok, true);
assert.equal(L.cleanVolunteerForm({ name: 'Grace', phone: '12', departments: ['Ushering'] }).ok, false, 'needs a phone');
assert.equal(L.cleanVolunteerForm({ name: 'Grace', phone: '+256 780 914274', departments: [] }).ok, false, 'needs a department');

// Translations: only complete versions are kept.
assert.deepEqual(Object.keys(L.cleanTranslations({ lg: { title: 'Abannakyewa beetaagibwa', body: 'Twetaaga abannakyewa mu bitongole byonna.' }, sw: { title: 'x', body: '' } })), ['lg']);
assert.equal(L.cleanPopupInput({ ...good, translations: { sw: { title: 'Wajitolea wanahitajika', body: 'Tunahitaji wajitolea katika idara zote.', signature: 'Utawala wa Kanisa' } } }, now).value.translations.sw.signature, 'Utawala wa Kanisa');

/* ── Handler flow with an in-memory database ── */
function makeDb(seed) {
  const tables = JSON.parse(JSON.stringify(seed));
  let n = 0;
  const get = (row, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), row);
  const join = (table, row) => (table === 'department_members' ? { ...row, departments: tables.departments.find((d) => d.id === row.department_id) || null } : row);
  return {
    tables,
    from(table) {
      const filters = [];
      let single = false;
      let write = null;
      const run = () => {
        if (write?.kind === 'insert') {
          const rows = write.rows.map((r) => ({ id: (++n, crypto.randomUUID()), created_at: new Date().toISOString(), ended_at: null, ...r }));
          (tables[table] ||= []).push(...rows);
          return { data: single ? rows[0] : rows, error: null };
        }
        const rows = (tables[table] || []).filter((r) => filters.every((f) => f(join(table, r))));
        if (write?.kind === 'update') { rows.forEach((r) => Object.assign(r, write.patch)); return { data: rows, error: null }; }
        const out = rows.map((r) => join(table, r));
        return { data: single ? out[0] ?? null : out, error: null };
      };
      const q = {
        select: () => q, order: () => q, limit: () => q,
        eq: (k, v) => { filters.push((r) => get(r, k) === v); return q; },
        in: (k, vs) => { filters.push((r) => vs.includes(get(r, k))); return q; },
        is: (k, v) => { filters.push((r) => (get(r, k) ?? null) === v); return q; },
        lte: (k, v) => { filters.push((r) => get(r, k) <= v); return q; },
        gt: (k, v) => { filters.push((r) => get(r, k) > v); return q; },
        gte: (k, v) => { filters.push((r) => get(r, k) >= v); return q; },
        maybeSingle: async () => { single = true; return run(); },
        single: async () => { single = true; return run(); },
        insert: (rows) => { write = { kind: 'insert', rows: Array.isArray(rows) ? rows : [rows] }; return q; },
        update: (patch) => { write = { kind: 'update', patch }; return q; },
        then: (res, rej) => Promise.resolve(run()).then(res, rej),
      };
      return q;
    },
  };
}
const JOY = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FIONA = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MEMBER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADMIN_DEPT = '22222222-2222-4222-8222-222222222222';
const db = makeDb({
  users: [{ id: JOY, role: 'MEMBER', name: 'Joy' }, { id: FIONA, role: 'MINISTRY_LEADER', name: 'Fiona' }, { id: MEMBER, role: 'MEMBER', name: 'Member' }],
  departments: [
    { id: ADMIN_DEPT, name: 'Administration', slug: 'administration', is_active: true, sort_order: 1 },
    { id: D1, name: 'Children', slug: 'children', is_active: true, sort_order: 2 },
  ],
  department_members: [
    { department_id: ADMIN_DEPT, user_id: JOY, dept_role: 'HEAD' },
    { department_id: D1, user_id: FIONA, dept_role: 'HEAD' },
  ],
  events: [
    { id: '33333333-3333-4333-8333-333333333333', name: 'PLCC CROSSOVER OVERNIGHT 2026 VOLUNTEER', date: '2099-12-31', rsvp_enabled: true, rsvp_close_at: '2099-12-31T19:00:00Z' },
    { id: '44444444-4444-4444-8444-444444444444', name: 'Sunday service', date: '2099-12-31', rsvp_enabled: false, rsvp_close_at: null },
  ],
  popup_announcements: [],
  popup_announcement_responses: [],
  user_notifications: [],
});
const handlerMod = await import('../api/_utils/popupAnnouncementsHandler.ts');
const { handlePopupAnnouncements, __testing } = handlerMod.default ?? handlerMod;
assert.ok(__testing, 'handler exposes test hooks');
// Stand-in for sign-in: the token is the user id.
__testing.useDb(db, (token) => {
  const u = db.tables.users.find((x) => x.id === token);
  return u ? { user: u, role: u.role } : { user: null, role: null };
});
const call = async (method, query, body, token) => {
  let status = 200; let json = null;
  const res = { setHeader() {}, status(s) { status = s; return res; }, json(j) { json = j; return res; }, end() { return res; } };
  await handlePopupAnnouncements({ method, query, body, headers: token ? { authorization: `Bearer ${token}` } : {} }, res);
  return { status, json };
};
const endsAt = new Date(Date.now() + 3600_000).toISOString();
const base = { translations: { lg: { title: 'Abannakyewa beetaagibwa!', body: 'Twetaaga abannakyewa mu bitongole byonna.', signature: '' } }, action: 'create', title: 'URGENT: VOLUNTEERS NEEDED!', body: 'Crossover Overnight volunteers needed.', audience: { kind: 'everyone' }, platforms: ['canaan', 'kalink', 'tribes', 'website'], startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt, volunteerForm: true };

assert.equal((await call('POST', {}, base, FIONA)).status, 403, 'department head can’t send church-wide');
const created = await call('POST', {}, base, JOY);
assert.equal(created.status, 200, 'Administration department sends church-wide');
const id = created.json.id;
const deptPost = await call('POST', {}, { ...base, title: 'Children’s team meeting', audience: { kind: 'department', departmentId: D1 }, platforms: ['tribes'], volunteerForm: false }, FIONA);
assert.equal(deptPost.status, 200, 'head sends to own department');

let seen = await call('GET', { platform: 'website' }, null, null);
assert.deepEqual(seen.json.popups.map((x) => x.title), ['URGENT: VOLUNTEERS NEEDED!'], 'website: church-wide only');
assert.equal(seen.json.popups[0].translations.lg.title, 'Abannakyewa beetaagibwa!', 'Luganda version served');
seen = await call('GET', { platform: 'tribes' }, null, MEMBER);
assert.deepEqual(seen.json.popups.map((x) => x.title), ['URGENT: VOLUNTEERS NEEDED!'], 'non-member doesn’t get the department one');
seen = await call('GET', { platform: 'tribes' }, null, FIONA);
assert.equal(seen.json.popups.length, 2, 'department member gets both');
assert.ok(seen.json.departments.includes('Children'), 'form lists departments');

const bad = await call('POST', {}, { action: 'answer', id, answer: 'registered', form: { name: 'A', phone: '1' } }, MEMBER);
assert.equal(bad.status, 400);
const reg = await call('POST', {}, { action: 'answer', id, answer: 'registered', form: { name: 'Mary N', phone: '+256 700 000000', departments: ['Ushering'] }, source: 'Ka Link' }, MEMBER);
assert.equal(reg.status, 200, 'sign-up accepted: ' + JSON.stringify(reg.json));
assert.ok(db.tables.user_notifications.some((n) => n.user_id === JOY), 'Church Administration notified');
seen = await call('GET', { platform: 'kalink' }, null, MEMBER);
assert.equal(seen.json.popups.length, 0, 'answered on one app → gone on the others');
const anon = await call('POST', {}, { action: 'answer', id, answer: 'registered', form: { name: 'Visitor', phone: '+256 711 111111', departments: ['Any department (where needed)'] } }, null);
assert.equal(anon.status, 200, 'website visitor can register');

// After the deadline: hidden and closed.
db.tables.popup_announcements.find((x) => x.id === id).ends_at = new Date(Date.now() - 1000).toISOString();
seen = await call('GET', { platform: 'website' }, null, null);
assert.equal(seen.json.popups.length, 0, 'gone after the end time');
const late = await call('POST', {}, { action: 'answer', id, answer: 'registered', form: { name: 'Late', phone: '+256 722 222222', departments: ['Media'] } }, null);
assert.equal(late.status, 410, 'no sign-ups after the deadline');

const manage = await call('GET', { action: 'manage' }, null, JOY);
assert.equal(manage.json.canChurchWide, true);
assert.equal(manage.json.announcements.find((x) => x.id === id).counts.registered, 2);
const fionaManage = await call('GET', { action: 'manage' }, null, FIONA);
assert.deepEqual(fionaManage.json.departments.map((d) => d.name), ['Children'], 'heads choose only their department');
assert.equal((await call('GET', { action: 'manage' }, null, MEMBER)).json.canPublish, false);

// Linked to an RSVP event: "Register" opens the event's sign-up page.
const RSVP_EV = '33333333-3333-4333-8333-333333333333';
assert.equal((await call('POST', {}, { ...base, title: 'Linked to a non-RSVP event', rsvpEventId: '44444444-4444-4444-8444-444444444444' }, JOY)).status, 400, 'only RSVP events can be linked');
const linked = await call('POST', {}, { ...base, title: 'Crossover volunteers (RSVP)', rsvpEventId: RSVP_EV }, JOY);
assert.equal(linked.status, 200);
seen = await call('GET', { platform: 'kalink' }, null, null);
const lp = seen.json.popups.find((x) => x.title === 'Crossover volunteers (RSVP)');
assert.match(lp.rsvpUrl, /\/#\/events\/33333333-3333-4333-8333-333333333333\/rsvp$/, 'pop-up links to the RSVP page');
const mm = await call('GET', { action: 'manage' }, null, JOY);
assert.deepEqual(mm.json.rsvpEvents.map((e) => e.name), ['PLCC CROSSOVER OVERNIGHT 2026 VOLUNTEER'], 'editor lists RSVP events');
db.tables.events[0].rsvp_close_at = new Date(Date.now() - 1000).toISOString();
seen = await call('GET', { platform: 'kalink' }, null, null);
assert.equal(seen.json.popups.find((x) => x.title === 'Crossover volunteers (RSVP)').rsvpUrl, null, 'no link once the RSVP has closed');

// Main button: chosen words, or any link (a link replaces the RSVP page / form).
const words = await call('POST', {}, { ...base, title: 'Sign-up words', rsvpEventId: RSVP_EV, buttonLabel: 'Sign up' }, JOY);
assert.equal(words.status, 200);
const viaLink = await call('POST', {}, { ...base, title: 'Opens a link', linkUrl: 'www.plccone.org/give', buttonLabel: 'Give now', rsvpEventId: RSVP_EV }, JOY);
assert.equal(viaLink.status, 200);
db.tables.events[0].rsvp_close_at = new Date(Date.now() + 86400_000).toISOString();
seen = await call('GET', { platform: 'tribes' }, null, null);
const w = seen.json.popups.find((x) => x.title === 'Sign-up words');
assert.equal(w.buttonLabel, 'Sign up', 'button words served');
assert.match(w.rsvpUrl || '', /\/rsvp$/);
const l = seen.json.popups.find((x) => x.title === 'Opens a link');
assert.equal(l.linkUrl, 'https://www.plccone.org/give', 'link cleaned and served');
assert.equal(l.rsvpUrl, null, 'a link replaces the RSVP page');
assert.equal(l.volunteerForm, false);
assert.equal((await call('POST', {}, { ...base, title: 'Bad link', linkUrl: 'javascript:alert(1)' }, JOY)).status, 400, 'unsafe links refused');

console.log('Pop-up announcements: church time, who sees what, who can publish, sign-ups, forwarding and the deadline passed.');
