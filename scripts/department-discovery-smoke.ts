/**
 * Ministry Discovery page (Dec 12 2026) — rules + API with an in-memory database.
 * Run: npx tsx scripts/department-discovery-smoke.ts
 */
import assert from 'node:assert/strict';
import { handleDepartments } from '../api/_utils/departments/handler.js';
import { DISCOVERY_SECTIONS, cleanDiscovery, defaultDiscovery, discoveryForViewer, sectionHasContent } from '../api/_utils/departments/discovery.js';

// ---------- pure rules ----------
const def = defaultDiscovery();
assert.ok(cleanDiscovery(def, true), 'default is valid');
assert.deepEqual(def.sections.map((s) => s.type), [...DISCOVERY_SECTIONS]);
const partial = cleanDiscovery({ schema: 1, hero: {}, sections: [{ id: 'join', type: 'join' }] }, true)!;
assert.equal(partial.sections.length, DISCOVERY_SECTIONS.length, 'missing sections are added');
assert.ok(partial.sections.slice(1).every((s) => s.hidden), '…hidden');
const D = '00000000-0000-4000-8000-000000000001';
const withPhoto = (path: string) => ({ ...def, sections: def.sections.map((s) => (s.type === 'gallery' ? { ...s, photos: [{ path, caption: '' }] } : s)) });
assert.equal(cleanDiscovery(withPhoto(`00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000009.webp`), true, D), null, 'another department’s photo refused');
assert.ok(cleanDiscovery(withPhoto(`${D}/00000000-0000-4000-8000-000000000009.webp`), true, D), 'own photo accepted');
assert.equal(cleanDiscovery({ ...def, sections: def.sections.map((s) => (s.type === 'gallery' ? { ...s, videos: ['https://evil.example/v'] } : s)) }, true), null, 'unapproved video refused');
assert.equal(cleanDiscovery({ ...def, sections: [...def.sections, { id: 'join-2', type: 'join' }] }, true), null, 'one of each section');
assert.equal(cleanDiscovery({ ...def, hero: { ...def.hero, headline: 'x'.repeat(200) } }, true), null, 'headline length');
assert.equal(cleanDiscovery({ ...def, sections: def.sections.map((s) => (s.type === 'purpose' ? { ...s, benefits: [{ title: '', text: 'no title', icon: 'Heart' }] } : s)) }, true), null, 'benefit needs a title');
const live = { mission: '', responsibilities: 0, leaders: 0, activities: 0 };
assert.equal(sectionHasContent({ id: 'p', type: 'purpose' }, live), false, 'empty sections hide');
assert.equal(sectionHasContent({ id: 't', type: 'testimonies' }, live), false, 'no fabricated testimonies');
assert.equal(sectionHasContent({ id: 'a', type: 'activities' }, { ...live, activities: 2 }), true);
const hiddenOne = { ...def, sections: def.sections.map((s) => (s.type === 'expect' ? { ...s, hidden: true } : s)) };
assert.ok(!discoveryForViewer(hiddenOne, false).sections.some((s) => s.type === 'expect'), 'hidden sections not sent to visitors');

// ---------- API ----------
type Row = Record<string, any>;
function fakeDb(tables: Record<string, Row[]>) {
  const from = (t: string) => {
    tables[t] = tables[t] || [];
    let rows = () => tables[t];
    const filters: ((r: Row) => boolean)[] = [];
    let op: 'select' | 'update' | 'delete' = 'select';
    let patch: Row = {};
    let inserted: Row[] | null = null;
    const apply = () => rows().filter((r) => filters.every((f) => f(r)));
    const q: any = {
      select: () => q,
      eq: (c: string, v: any) => (filters.push((r) => c === 'department_activities.status'
        ? tables.department_activities.some((activity) => activity.id === r.activity_id && activity.status === v)
        : r[c] === v), q),
      neq: (c: string, v: any) => (filters.push((r) => r[c] !== v), q),
      ilike: (c: string, v: string) => { const needle = v.replace(/%/g, '').toLowerCase(); return (filters.push((r) => String(r[c] || '').toLowerCase().includes(needle)), q); },
      in: (c: string, v: any[]) => (filters.push((r) => v.includes(r[c])), q),
      gte: (c: string, v: any) => (filters.push((r) => r[c] >= v), q),
      lte: (c: string, v: any) => (filters.push((r) => r[c] <= v), q),
      is: (c: string, v: any) => (filters.push((r) => (r[c] ?? null) === v), q),
      order: () => q,
      limit: () => q,
      range: (lo: number, hi: number) => ((q._range = [lo, hi]), q),
      insert: (row: Row | Row[]) => {
        if (Array.isArray(row)) { inserted = row.map((x) => ({ id: x.id || `00000000-0000-4000-9000-${String(tables[t].length + 100 + Math.random() * 1e6 | 0).padStart(12, '0')}`, ...x })); inserted.forEach((x) => tables[t].push(x)); return q; }
        if ((t === 'departments' && tables[t].some((r) => r.slug === row.slug)) || ((t === 'department_workspaces' || t === 'department_discovery' || t === 'department_join_requests') && tables[t].some((r) => r.department_id === row.department_id && (t !== 'department_join_requests' || r.user_id === row.user_id)))) {
          inserted = null;
          q._err = { code: '23505', message: 'duplicate' };
          return q;
        }
        const r = { id: row.id || `00000000-0000-4000-8000-${String(tables[t].length + 100).padStart(12, '0')}`, published_version: 0, draft_version: 0, ...row };
        tables[t].push(r);
        inserted = [r];
        return q;
      },
      upsert: (row: Row) => {
        const key = t === 'department_members' ? ['department_id', 'user_id'] : ['dept_role', 'permission'];
        const found = tables[t].find((r) => key.every((k) => r[k] === row[k]));
        if (found) Object.assign(found, row); else tables[t].push({ ...row });
        return Promise.resolve({ error: null });
      },
      update: (p: Row) => ((op = 'update'), (patch = p), q),
      delete: () => ((op = 'delete'), q),
      single: () => Promise.resolve(q._err ? { data: null, error: q._err } : { data: inserted?.[0], error: null }),
      maybeSingle: () => {
        const row = apply()[0];
        if (row && op === 'update') Object.assign(row, patch);
        if (row && op === 'delete') tables[t] = rows().filter((item) => item !== row);
        return Promise.resolve({ data: row ? { ...row } : null, error: null });
      },
      then: (resolve: any) => {
        if (q._err) return resolve({ data: null, error: q._err });
        if (op === 'update') { const hit = apply(); hit.forEach((r) => Object.assign(r, patch)); return resolve({ data: hit.map((r) => ({ ...r })), error: null }); }
        if (op === 'delete') { const keep = rows().filter((r) => !filters.every((f) => f(r))); tables[t] = keep; return resolve({ error: null }); }
        if (inserted) return resolve({ data: inserted, error: null });
        const all = apply().map((r) => ({ ...r }));
        return resolve({ data: q._range ? all.slice(q._range[0], q._range[1] + 1) : all, count: all.length, error: null });
      },
    };
    return q;
  };
  const storage = { from: () => ({ upload: async () => ({ error: null }), createSignedUrls: async () => ({ data: [] }), remove: async () => ({}) }) };
  return { from, storage, rpc: async (name: string, args: Row) => {
    assert.equal(name, 'decide_department_join');
    const request = tables.department_join_requests.find((row) => row.department_id === args.p_department && row.user_id === args.p_user);
    if (!request) return { data: false };
    tables.department_join_requests = tables.department_join_requests.filter((row) => row !== request);
    if (args.p_approve) tables.department_members.push({ department_id: args.p_department, user_id: args.p_user, dept_role: 'MEMBER' });
    return { data: true };
  } };
}



const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = U(1), B = U(2);
const users = { head: U(12), member: U(13), visitor: U(14), headB: U(18), pastor: U(20) };
const tables: Record<string, Row[]> = {
  users: [
    { id: users.head, name: 'Karungi Faith', role: 'MEMBER', avatar_url: 'https://abc.supabase.co/storage/v1/object/public/avatars/k.jpg' },
    { id: users.member, name: 'Member M', role: 'MEMBER' },
    { id: users.visitor, name: 'Visitor V', role: 'MEMBER' },
    { id: users.headB, name: 'Head B', role: 'MEMBER', avatar_url: 'https://evil.example/x.jpg' },
    { id: users.pastor, name: 'Ps P', role: 'PASTOR' },
  ],
  departments: [
    { id: A, slug: 'intercession', name: 'Intercession', mission: 'Stand in the gap', core_values: ['Faithfulness'], responsibilities: ['Pray'], accountability: [], is_active: true, sort_order: 1, color: '#0f3d2c', icon: 'HandHeart', sidebar: null },
    { id: B, slug: 'media', name: 'Media', mission: '', core_values: [], responsibilities: [], accountability: [], is_active: true, sort_order: 2, color: '#22577a', icon: 'Clapperboard', sidebar: null },
  ],
  department_members: [
    { department_id: A, user_id: users.head, dept_role: 'HEAD' },
    { department_id: A, user_id: users.member, dept_role: 'MEMBER' },
    { department_id: B, user_id: users.headB, dept_role: 'HEAD' },
  ],
  department_role_permissions: [], department_role_overrides: [], department_audit: [],
  department_workspaces: [], department_workspace_revisions: [], department_workspace_templates: [],
  department_discovery: [], department_join_requests: [],
};
const db = fakeDb(tables);
const roleOf = (id: string) => tables.users.find((u) => u.id === id)!.role;
async function call(as: string, method: 'GET' | 'POST', input: Row = {}) {
  let status = 0;
  let body: any = null;
  const res: any = { setHeader() {}, status(s: number) { status = s; return res; }, json(b: any) { body = b; return res; } };
  const req: any = method === 'GET' ? { method, query: input } : { method, query: {}, body: input };
  await handleDepartments(req, res, { admin: db, verify: (async () => ({ user: { id: as }, role: roleOf(as) })) as any });
  return { status, body };
}

const run = async () => {
  // Visitor: Discovery page, no internal workspace cards, no drafts.
  let r = await call(users.visitor, 'GET', { id: A });
  assert.equal(r.status, 200);
  assert.equal(r.body.discovery.isDefault, true, 'every department has a Discovery page automatically');
  assert.equal(r.body.discovery.draft, undefined);
  assert.equal(r.body.workspace.config.sections.length, 0, 'visitors are not sent workspace cards');
  assert.equal(r.body.members, null, 'no member list for visitors');
  assert.equal(r.body.discovery.leaders[0].avatarUrl, 'https://abc.supabase.co/storage/v1/object/public/avatars/k.jpg', 'leader photo from the database');
  r = await call(users.visitor, 'GET', { id: B });
  assert.equal(r.body.discovery.leaders[0].avatarUrl, null, 'outside photo addresses are not passed on');

  // Members still get their workspace.
  r = await call(users.member, 'GET', { id: A });
  assert.ok(r.body.workspace.config.sections.length > 0, 'members keep the internal workspace');
  r = await call(users.pastor, 'GET', { id: A });
  assert.ok(r.body.workspace.config.sections.length > 0, 'leadership keeps the internal workspace');

  // Rights
  const page = r.body.discovery.config;
  const mine = { ...page, hero: { ...page.hero, headline: 'Stand in the gap with us', welcome: 'Come and pray with us.' },
    sections: page.sections.map((s: any) => s.type === 'purpose' ? { ...s, benefits: [{ title: 'Grow in prayer', text: 'Learn to pray with others', icon: 'Flame' }] } : s.type === 'expect' ? { ...s, hidden: true, requirements: ['Attend one watch a week'] } : s) };
  r = await call(users.visitor, 'POST', { action: 'discovery_save_draft', id: A, config: mine, baseDraftVersion: 0 });
  assert.equal(r.status, 403, 'visitors cannot edit');
  r = await call(users.member, 'POST', { action: 'discovery_publish', id: A, config: mine, baseVersion: 0 });
  assert.equal(r.status, 403, 'members cannot publish');
  r = await call(users.headB, 'POST', { action: 'discovery_save_draft', id: A, config: mine, baseDraftVersion: 0 });
  assert.equal(r.status, 403, 'another department’s head cannot edit');

  // Draft stays private; publish makes it live.
  r = await call(users.head, 'POST', { action: 'discovery_save_draft', id: A, config: mine, baseDraftVersion: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call(users.visitor, 'GET', { id: A });
  assert.equal(r.body.discovery.config.hero.headline, undefined, 'visitors never see drafts');
  r = await call(users.head, 'GET', { id: A });
  assert.equal(r.body.discovery.draft.config.hero.headline, 'Stand in the gap with us');
  r = await call(users.head, 'POST', { action: 'discovery_publish', id: A, config: mine, baseVersion: 0, baseDraftVersion: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call(users.visitor, 'GET', { id: A });
  assert.equal(r.body.discovery.config.hero.headline, 'Stand in the gap with us');
  assert.ok(!r.body.discovery.config.sections.some((s: any) => s.type === 'expect'), 'hidden section not sent');
  r = await call(users.head, 'POST', { action: 'discovery_publish', id: A, config: mine, baseVersion: 0, baseDraftVersion: 2 });
  assert.equal(r.status, 409, 'stale publish is a conflict');
  r = await call(users.headB, 'GET', { id: B });
  assert.equal(r.body.discovery.isDefault, true, 'departments are independent');
  r = await call(users.head, 'POST', { action: 'discovery_save_draft', id: A, config: { ...mine, hero: { ...mine.hero, banner: { kind: 'upload', path: `${B}/${U(77)}.webp` } } }, baseDraftVersion: 2 });
  assert.equal(r.status, 400, 'cannot use another department’s picture');

  // Join workflow: request, no access until approved, no duplicates.
  r = await call(users.visitor, 'POST', { action: 'join_request', id: A });
  assert.equal(r.status, 200);
  r = await call(users.visitor, 'POST', { action: 'join_request', id: A });
  assert.equal(r.status, 200, 'second tap is harmless');
  assert.equal(tables.department_join_requests.filter((x) => x.user_id === users.visitor).length, 1, 'no duplicate requests');
  r = await call(users.visitor, 'GET', { id: A });
  assert.equal(r.body.amIMember, false, 'no access before approval');
  assert.equal(r.body.joins.requested, true, 'shows Request pending');
  assert.equal(r.body.workspace.config.sections.length, 0);
  r = await call(users.member, 'POST', { action: 'join_request', id: A });
  assert.equal(r.status, 403, 'members cannot request again');

  assert.ok(tables.department_audit.some((a) => a.action === 'discovery.published'));
  console.log('department discovery smoke: OK');
};
run().catch((e) => { console.error(e); process.exit(1); });
