/**
 * Department Workspaces (Dec 12 2026) — rules + API with an in-memory database.
 * Run: npx tsx scripts/department-workspaces-smoke.ts
 */
import assert from 'node:assert/strict';
import { handleDepartments } from '../api/_utils/departments/handler.js';
import {
  BUILT_IN_TEMPLATES,
  canEditWidget,
  canViewWidget,
  cleanWorkspace,
  defaultWorkspace,
  embedSrc,
  findWidget,
  patchWidgetContent,
  templateFrom,
  workspaceForViewer,
  type WorkspaceConfig,
} from '../api/_utils/departments/workspace.js';
import { addSection, addWidget, duplicateWidget, moveWidget, nudgeWidget, removeSection, accentColor, contrastWithWhite } from '../lib/workspace.js';

// ---------- pure rules ----------
const def = defaultWorkspace(null);
assert.ok(cleanWorkspace(def, true), 'the default workspace is valid');
assert.deepEqual(defaultWorkspace(null), defaultWorkspace(null), 'default ids are stable between loads');
for (const t of BUILT_IN_TEMPLATES) assert.ok(cleanWorkspace(t.build(), true), `built-in template ${t.key} is valid`);

// Old Dec 10 sidebar carries over (content and audience kept).
const fromSidebar = defaultWorkspace([
  { id: 'scripture', type: 'scripture', visibility: 'everyone', text: 'Stand in the gap', reference: 'Ezekiel 22:30 (KJV)' },
  { id: 'note-x', type: 'note', visibility: 'leaders', text: 'Leaders only note' },
  { id: 'core-values', type: 'core_values', visibility: 'members', title: 'Our values' },
]);
const verse = fromSidebar.sections.flatMap((s) => s.widgets).find((w) => w.type === 'scripture')!;
assert.equal(verse.config.text, 'Stand in the gap');
const note = fromSidebar.sections.flatMap((s) => s.widgets).find((w) => w.type === 'text')!;
assert.equal(note.view, 'leaders', 'old leaders-only note stays leaders-only');
assert.equal(fromSidebar.sections.flatMap((s) => s.widgets).filter((w) => w.type === 'core_values').length, 1, 'core values not doubled');

// Validation
const bad = (mut: (c: any) => void) => { const c = JSON.parse(JSON.stringify(def)); mut(c); return cleanWorkspace(c, true); };
assert.equal(bad((c) => { c.sections[0].widgets[0].type = 'script'; }), null, 'unknown widget type refused');
assert.equal(bad((c) => { c.sections[0].widgets.push({ ...c.sections[0].widgets[0] }); }), null, 'duplicate ids refused');
assert.equal(bad((c) => { c.sections[0].widgets.push({ id: 'mission-2', type: 'mission', size: 'half', view: 'everyone', edit: 'customizers', config: {} }); }), null, 'second mission refused');
assert.equal(bad((c) => { c.theme.accent = '#ff00ff'; }), null, 'accent must be from the palette');
assert.equal(bad((c) => { c.sections[0].widgets[0].view = 'world'; }), null);
assert.equal(bad((c) => { c.sections[0].widgets.push({ id: 'r1', type: 'resources', size: 'third', view: 'everyone', edit: 'customizers', config: { links: [{ label: 'x', url: 'javascript:alert(1)' }] } }); }), null, 'javascript: links refused');
assert.equal(bad((c) => { c.sections[0].widgets.push({ id: 'e1', type: 'embed', size: 'half', view: 'everyone', edit: 'customizers', config: { url: 'https://evil.example/x' } }); }), null, 'unapproved embed refused');
assert.equal(bad((c) => { c.theme.banner = { kind: 'upload', path: '00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003.webp' }; }) === null, false, 'banner path ok without a department check');
const DEPT_A = '00000000-0000-4000-8000-000000000001';
assert.equal(cleanWorkspace({ ...def, theme: { ...def.theme, banner: { kind: 'upload', path: '00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003.webp' } } }, true, DEPT_A), null, 'a department cannot use another department’s banner');
const html = cleanWorkspace({ ...def, sections: [{ id: 's', widgets: [{ id: 't', type: 'text', size: 'half', view: 'everyone', edit: 'customizers', config: { body: '<script>alert(1)</script>' } }] }] }, true)!;
assert.equal(findWidget(html, 't')!.config.body, '<script>alert(1)</script>', 'text is kept as text (React escapes it; no HTML rendering)');

// Embeds: only approved providers, rewritten to their embed address.
assert.equal(embedSrc('https://www.youtube.com/watch?v=dQw4w9WgXcQ')!.src, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
assert.equal(embedSrc('https://youtu.be/dQw4w9WgXcQ')!.provider, 'youtube');
assert.equal(embedSrc('https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view')!.src, 'https://drive.google.com/file/d/1AbCdEfGhIjKlMn/preview');
assert.equal(embedSrc('https://calendar.google.com/calendar/embed?src=plcc%40gmail.com')!.provider, 'google_calendar');
assert.equal(embedSrc('http://www.youtube.com/watch?v=dQw4w9WgXcQ'), null, 'https only');
assert.equal(embedSrc('https://www.youtube.com.evil.com/watch?v=dQw4w9WgXcQ'), null, 'look-alike host refused');
assert.equal(embedSrc('javascript:alert(1)'), null);

// Viewers
const V = (o: Partial<Parameters<typeof canViewWidget>[1]>) => ({ canCustomize: false, isMember: false, isLeader: false, isHead: false, ...o });
const leadersOnly = { view: 'leaders' as const, hidden: false };
assert.equal(canViewWidget(leadersOnly, V({ isMember: true })), false, 'members do not see leaders-only cards');
assert.equal(canViewWidget(leadersOnly, V({ isLeader: true })), true);
assert.equal(canViewWidget({ view: 'everyone', hidden: true }, V({ isHead: true })), false, 'hidden cards are hidden from heads who cannot customize');
assert.equal(canViewWidget({ view: 'heads', hidden: false }, V({ isLeader: true })), false, 'secretary does not see head-only cards');
const checklist = { type: 'checklist' as const, edit: 'members' as const, view: 'members' as const, hidden: false };
assert.equal(canEditWidget(checklist, V({ isMember: true })), true, 'members tick a members checklist');
assert.equal(canEditWidget(checklist, V({})), false, 'outsiders cannot');
assert.equal(canEditWidget({ ...checklist, type: 'mission' as any }, V({ canCustomize: true })), false, 'data cards have no in-place content');

const secret: WorkspaceConfig = { ...def, sections: [{ id: 's1', widgets: [
  { id: 'pub', type: 'text', size: 'half', view: 'everyone', edit: 'customizers', config: { body: 'Hello' } },
  { id: 'sec', type: 'text', size: 'half', view: 'leaders', edit: 'customizers', config: { body: 'Leaders only plan' } },
  { id: 'hid', type: 'text', size: 'half', view: 'everyone', edit: 'customizers', hidden: true, config: { body: 'Not ready' } },
] }] };
const forMember = workspaceForViewer(secret, V({ isMember: true }));
assert.deepEqual(forMember.sections[0].widgets.map((w) => w.id), ['pub'], 'restricted and hidden cards are removed before sending');
assert.equal(workspaceForViewer(secret, V({ canCustomize: true })).sections[0].widgets.length, 3);

// Content patches only touch content fields
assert.ok(patchWidgetContent(secret, 'pub', { body: 'Hi' }));
assert.equal(patchWidgetContent(secret, 'pub', { view: 'everyone' }), null, 'cannot change access through a content edit');
assert.equal(patchWidgetContent(def, def.sections[0].widgets[0].id, { body: 'x' }), null, 'mission is not a content card');

// Templates strip access, ticks and uploaded banners
const tpl = templateFrom({ ...secret, theme: { ...def.theme, title: 'Intercession Department', banner: { kind: 'upload', path: 'a/b.webp' } }, sections: [{ id: 's', widgets: [
  { id: 'c', type: 'checklist', size: 'third', view: 'leaders', edit: 'members', config: { items: [{ id: 'i1', text: 'Mics', done: true }] } },
  { id: 'h', type: 'text', size: 'third', view: 'everyone', edit: 'customizers', hidden: true, config: { body: 'secret draft' } },
] }] });
const tw = tpl.sections[0].widgets;
assert.equal(tw.length, 1, 'hidden cards are not copied');
assert.equal(tw[0].view, 'everyone');
assert.equal(tw[0].edit, 'customizers');
assert.equal(tw[0].config.items![0].done, false);
assert.equal(tpl.theme.banner.kind, 'preset');
assert.equal(tpl.theme.title, undefined);

// Editor operations
let c: WorkspaceConfig = defaultWorkspace(null);
const added = addWidget(c, 'checklist', 'main', 0)!;
c = added.config;
assert.equal(c.sections[0].widgets[0].type, 'checklist');
assert.equal(addWidget(c, 'mission'), null, 'only one mission');
c = duplicateWidget(c, added.id)!.config;
assert.equal(c.sections[0].widgets.filter((w) => w.type === 'checklist').length, 2);
c = moveWidget(c, added.id, 'more', 0);
assert.equal(c.sections[1].widgets[0].id, added.id);
c = nudgeWidget(c, added.id, -1);
assert.equal(c.sections[0].widgets.at(-1)!.id, added.id, 'nudging past the top moves into the section above');
c = addSection(c, 'Extra');
const before = c.sections.reduce((n, s) => n + s.widgets.length, 0);
c = removeSection(c, c.sections[1].id);
assert.equal(c.sections.reduce((n, s) => n + s.widgets.length, 0), before, 'removing a section keeps its cards');
assert.ok(cleanWorkspace(c, true), 'edited workspace is still valid');
assert.ok(contrastWithWhite(accentColor({ ...def.theme, accent: '' }, '#e0c875')) >= 4.5, 'light department colours are darkened for white text');

// ---------- API with an in-memory database ----------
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
        if ((t === 'departments' && tables[t].some((r) => r.slug === row.slug)) || (t === 'department_workspaces' && tables[t].some((r) => r.department_id === row.department_id))) {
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
const users = { apostle: U(10), head: U(12), member: U(13), outsider: U(14), assistant: U(15), headB: U(18), secretary: U(19) };
const tables: Record<string, Row[]> = {
  users: [
    { id: users.apostle, name: 'Apostle Joshua', role: 'SUPER_ADMIN' },
    { id: users.head, name: 'Karungi Faith', role: 'MEMBER' },
    { id: users.member, name: 'Member M', role: 'MEMBER' },
    { id: users.outsider, name: 'Outsider O', role: 'MEMBER' },
    { id: users.assistant, name: 'Jolly Senjju', role: 'MEMBER' },
    { id: users.headB, name: 'Head B', role: 'MEMBER' },
    { id: users.secretary, name: 'Sec S', role: 'MEMBER' },
  ],
  departments: [
    { id: A, slug: 'intercession', name: 'Intercession', mission: 'Stand in the gap', core_values: ['Faithfulness'], responsibilities: ['Pray'], accountability: ['Report'], is_active: true, sort_order: 1, color: '#0f3d2c', icon: 'HandHeart',
      sidebar: [{ id: 'note-a', type: 'note', visibility: 'leaders', text: 'Leaders: fast on Friday' }] },
    { id: B, slug: 'media', name: 'Media', mission: '', core_values: [], responsibilities: [], accountability: [], is_active: true, sort_order: 2, color: '#22577a', icon: 'Clapperboard', sidebar: null },
  ],
  department_members: [
    { department_id: A, user_id: users.head, dept_role: 'HEAD' },
    { department_id: A, user_id: users.assistant, dept_role: 'ASSISTANT_HEAD' },
    { department_id: A, user_id: users.secretary, dept_role: 'SECRETARY' },
    { department_id: A, user_id: users.member, dept_role: 'MEMBER' },
    { department_id: B, user_id: users.headB, dept_role: 'HEAD' },
  ],
  department_role_permissions: [],
  department_role_overrides: [],
  department_audit: [],
  department_workspaces: [],
  department_workspace_revisions: [],
  department_workspace_templates: [],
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
  // Every department has a workspace automatically (no row yet).
  let r = await call(users.member, 'GET', { id: B });
  assert.equal(r.status, 200);
  assert.equal(r.body.workspace.isDefault, true, 'new department gets the default workspace');
  assert.equal(r.body.workspace.canCustomize, false);
  assert.equal(r.body.workspace.draft, undefined, 'drafts never reach non-customizers');

  // The old leaders-only sidebar note carries over and stays restricted.
  r = await call(users.member, 'GET', { id: A });
  const memberIds = r.body.workspace.config.sections.flatMap((s: any) => s.widgets.map((w: any) => w.type));
  assert.ok(!memberIds.includes('text'), 'member does not receive the leaders-only note');
  r = await call(users.secretary, 'GET', { id: A });
  assert.ok(r.body.workspace.config.sections.some((s: any) => s.widgets.some((w: any) => w.config.body === 'Leaders: fast on Friday')), 'leaders do');
  assert.equal(r.body.workspace.canCustomize, false, 'secretary cannot customize by default');

  // Rights: Head and Assistant Head customize their own department only.
  r = await call(users.head, 'GET', { id: A });
  assert.equal(r.body.workspace.canCustomize, true);
  const base: WorkspaceConfig = r.body.workspace.config;
  r = await call(users.assistant, 'GET', { id: A });
  assert.equal(r.body.workspace.canCustomize, true, 'assistant head may customize by default');
  r = await call(users.headB, 'POST', { action: 'workspace_save_draft', id: A, config: base, baseDraftVersion: 0 });
  assert.equal(r.status, 403, 'another department’s head cannot customize');
  r = await call(users.member, 'POST', { action: 'workspace_publish', id: A, config: base, baseVersion: 0 });
  assert.equal(r.status, 403, 'members cannot publish');
  r = await call(users.outsider, 'POST', { action: 'workspace_revisions', id: A });
  assert.equal(r.status, 403, 'outsiders cannot read history');

  // Invalid config is refused by the server.
  r = await call(users.head, 'POST', { action: 'workspace_save_draft', id: A, config: { ...base, theme: { ...base.theme, accent: '#123456' } }, baseDraftVersion: 0 });
  assert.equal(r.status, 400);

  // Draft: saved, invisible to members, conflict-protected.
  const draft = addWidget(base, 'checklist', base.sections[0].id, 0)!;
  const cl = draft.config.sections[0].widgets[0];
  cl.edit = 'members'; cl.view = 'members'; cl.config.items = [{ id: 'i1', text: 'Open the prayer room', done: false }];
  r = await call(users.head, 'POST', { action: 'workspace_save_draft', id: A, config: draft.config, baseDraftVersion: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.draftVersion, 1);
  r = await call(users.member, 'GET', { id: A });
  assert.equal(r.body.workspace.draft, undefined);
  assert.ok(!r.body.workspace.config.sections.some((s: any) => s.widgets.some((w: any) => w.type === 'checklist')), 'unpublished changes are not shown to members');
  r = await call(users.assistant, 'POST', { action: 'workspace_save_draft', id: A, config: base, baseDraftVersion: 0 });
  assert.equal(r.status, 409, 'stale draft save is a conflict');
  assert.match(r.body.error, /Karungi Faith changed this workspace draft/);

  // Publish
  r = await call(users.head, 'POST', { action: 'workspace_publish', id: A, config: draft.config, baseVersion: 0, baseDraftVersion: 1, note: 'Added checklist' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(tables.department_workspace_revisions.length, 1);
  assert.equal(tables.department_workspaces[0].draft, null);
  r = await call(users.member, 'GET', { id: A });
  assert.equal(r.body.workspace.version, 1);
  assert.ok(r.body.workspace.config.sections.some((s: any) => s.widgets.some((w: any) => w.id === cl.id)), 'members see the published checklist');
  r = await call(users.assistant, 'POST', { action: 'workspace_publish', id: A, config: base, baseVersion: 0, baseDraftVersion: 2 });
  assert.equal(r.status, 409, 'publishing over a newer version is a conflict');

  // Department isolation: Media is untouched.
  r = await call(users.headB, 'GET', { id: B });
  assert.equal(r.body.workspace.isDefault, true, 'one department’s changes never touch another');

  // Members tick the checklist in place; outsiders cannot; access cannot be changed that way.
  r = await call(users.member, 'POST', { action: 'workspace_widget_update', id: A, widgetId: cl.id, patch: { items: [{ id: 'i1', text: 'Open the prayer room', done: true }] }, baseVersion: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(tables.department_workspaces[0].published.sections[0].widgets[0].config.items[0].done, true);
  r = await call(users.outsider, 'POST', { action: 'workspace_widget_update', id: A, widgetId: cl.id, patch: { items: [] }, baseVersion: 2 });
  assert.equal(r.status, 403, 'outsiders cannot change a members checklist');
  r = await call(users.member, 'POST', { action: 'workspace_widget_update', id: A, widgetId: cl.id, patch: { view: 'everyone' }, baseVersion: 2 });
  assert.equal(r.status, 400, 'content edits cannot change access');

  // History and restore (own department only)
  r = await call(users.head, 'POST', { action: 'workspace_revisions', id: A });
  assert.equal(r.body.revisions.length, 1);
  const revId = r.body.revisions[0].id;
  r = await call(users.headB, 'POST', { action: 'workspace_revision_get', id: B, revisionId: revId });
  assert.equal(r.status, 404, 'cannot read another department’s history');
  r = await call(users.head, 'POST', { action: 'workspace_revision_get', id: A, revisionId: revId });
  assert.equal(r.status, 200);

  // Templates: saved without access settings; copy-from leaves out restricted cards.
  r = await call(users.head, 'POST', { action: 'workspace_template_save', id: A, name: 'Prayer team', config: draft.config });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const saved = tables.department_workspace_templates[0].config;
  assert.ok(saved.sections.flatMap((s: any) => s.widgets).every((w: any) => w.edit === 'customizers'), 'templates keep no edit rights');
  r = await call(users.headB, 'POST', { action: 'workspace_copy_from', id: B, sourceId: A });
  assert.equal(r.status, 200);
  const copied = r.body.config.sections.flatMap((s: any) => s.widgets);
  assert.ok(!copied.some((w: any) => w.type === 'checklist'), 'members-only cards are not copied to another department');
  assert.ok(!copied.some((w: any) => w.config.body === 'Leaders: fast on Friday'), 'leaders-only text is not copied');
  r = await call(users.headB, 'POST', { action: 'workspace_template_apply_many', id: B, departmentIds: [A], config: base });
  assert.equal(r.status, 403, 'only church admins apply to other departments');
  r = await call(users.apostle, 'POST', { action: 'workspace_template_apply_many', id: A, departmentIds: [B], config: base });
  assert.deepEqual(r.body.applied, ['Media']);
  assert.ok(tables.department_workspaces.find((w) => w.department_id === B).draft, 'applied as a draft');
  assert.equal(tables.department_workspaces.find((w) => w.department_id === B).published ?? null, null, 'not published for them');

  // Head can turn off the Assistant Head's right; then they cannot customize.
  r = await call(users.head, 'POST', { action: 'dept_permission_set', id: A, deptRole: 'ASSISTANT_HEAD', permission: 'workspace.customize', allowed: false });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call(users.assistant, 'GET', { id: A });
  assert.equal(r.body.workspace.canCustomize, false, 'delegated right can be withdrawn');

  // Audit
  assert.ok(tables.department_audit.some((a) => a.action === 'workspace.published'));

  // Uploaded banner path must be this department’s.
  r = await call(users.head, 'POST', { action: 'workspace_save_draft', id: A, config: { ...base, theme: { ...base.theme, banner: { kind: 'upload', path: `${B}/${U(99)}.webp` } } }, baseDraftVersion: tables.department_workspaces[0].draft_version });
  assert.equal(r.status, 400, 'cannot use another department’s banner');

  console.log('department workspaces smoke: OK');
};
run().catch((e) => { console.error(e); process.exit(1); });
