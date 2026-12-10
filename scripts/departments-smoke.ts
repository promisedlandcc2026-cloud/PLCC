/** PLCC Core Departments — rules + API with an in-memory database. Run: npx tsx scripts/departments-smoke.ts */
import assert from 'node:assert/strict';
import {
  buildMatrix,
  canAssignRole,
  churchAccess,
  cleanList,
  departmentPermissions,
  slugify,
} from '../api/_utils/departments/access.js';
import { handleDepartments } from '../api/_utils/departments/handler.js';
import { canDecide, kampalaToIso, parseActivityInput, visibleActivityStatuses } from '../api/_utils/departments/workflow.js';
import { attendanceRate, canActOnReq, computePerformance, initialReqStatus, lastMonths, normalisePeriod, parseMarks } from '../api/_utils/departments/workflow3.js';

// ---------- pure rules ----------
const m = buildMatrix([]);
const none = churchAccess('MEMBER');
assert.equal(departmentPermissions(none, 'HEAD', m)['finance.view'], true, 'head sees money');
assert.equal(departmentPermissions(none, 'ASSISTANT_HEAD', m)['finance.view'], false, 'assistant head does not see money by default');
assert.equal(departmentPermissions(none, 'MEMBER', m)['members.view'], false, 'members do not see other members');
assert.equal(departmentPermissions(none, null, m)['profile.edit'], false, 'outsider cannot edit');
assert.equal(departmentPermissions(churchAccess('PASTOR'), null, m)['finance.view'], true, 'pastor oversight sees money');
assert.equal(departmentPermissions(churchAccess('PASTOR'), null, m)['members.manage'], false, 'pastor oversight does not manage structure');
assert.equal(departmentPermissions(churchAccess('ADMIN'), null, m)['finance.view'], false, 'back-end admin does not see money');
assert.equal(departmentPermissions(churchAccess('ADMIN'), null, m)['members.manage'], true, 'admin manages members');
assert.equal(departmentPermissions(churchAccess('FINANCE'), null, m)['finance.view'], true, 'finance sees money');
assert.equal(departmentPermissions(churchAccess('SUPER_ADMIN'), null, m)['finance.view'], true, 'apostle sees all');

const m2 = buildMatrix([
  { dept_role: 'MEMBER', permission: 'members.view', allowed: true },
  { dept_role: 'HEAD', permission: 'finance.view', allowed: false },
  { dept_role: 'TREASURER', permission: 'finance.view', allowed: false },
  { dept_role: 'BOSS', permission: 'finance.view', allowed: true },
]);
assert.equal(m2.MEMBER.has('members.view'), true, 'override grants');
assert.equal(m2.HEAD.has('finance.view'), true, 'head cannot be limited');
assert.equal(m2.TREASURER.has('finance.view'), false, 'override removes');

const headPerms = departmentPermissions(none, 'HEAD', m);
const a = (o: Partial<Parameters<typeof canAssignRole>[0]>) =>
  canAssignRole({ church: none, perms: headPerms, actorId: 'h', targetId: 't', targetCurrentRole: null, next: 'MEMBER', actorRole: 'HEAD', ...o }).ok;
assert.equal(a({}), true, 'head adds a member');
assert.equal(a({ next: 'SECRETARY' }), true, 'head names a secretary');
assert.equal(a({ next: 'TREASURER' }), true, 'Dec 4: head names their treasurer');
assert.equal(a({ next: 'ASSISTANT_HEAD' }), true, 'Dec 4: head names their assistant head');
assert.equal(a({ next: 'TREASURER', actorRole: 'ASSISTANT_HEAD' }), false, 'an assistant head cannot name the treasurer');
assert.equal(a({ next: 'HEAD' }), false, 'head cannot name another head');
assert.equal(a({ targetCurrentRole: 'ASSISTANT_HEAD', next: null }), true, 'Dec 4: head can remove their assistant head');
assert.equal(a({ targetCurrentRole: 'HEAD', next: 'MEMBER', targetId: 'h2' }), false, 'head cannot demote another head');
assert.equal(a({ targetId: 'h', next: null, targetCurrentRole: 'HEAD' }), false, 'head cannot remove self');
assert.equal(
  canAssignRole({ church: none, perms: departmentPermissions(none, 'SECRETARY', m), actorId: 's', targetId: 't', targetCurrentRole: null, next: 'MEMBER' }).ok,
  false,
  'secretary cannot add members by default'
);
assert.equal(
  canAssignRole({ church: churchAccess('ADMIN'), perms: departmentPermissions(churchAccess('ADMIN'), null, m), actorId: 'x', targetId: 't', targetCurrentRole: null, next: 'HEAD' }).ok,
  true,
  'admin names a head'
);
assert.deepEqual(cleanList(['  a  ', '', 'b']), ['a', 'b']);
assert.equal(cleanList('x'), null);
assert.equal(cleanList(new Array(16).fill('x')), null);
assert.equal(slugify('Ushering & Protocol'), 'ushering-and-protocol');

// ---------- Phase 2 pure rules ----------
assert.equal(kampalaToIso('2026-12-05', '18:30'), '2026-12-05T15:30:00.000Z', 'Uganda is UTC+3');
assert.equal(kampalaToIso('2026-12-05', '25:00'), null);
const NOW = new Date('2026-12-01T00:00:00Z');
assert.equal(parseActivityInput({ title: 'Choir retreat', date: '2026-12-05', startTime: '09:00', endTime: '08:00' }, { mayBudget: false, now: NOW }).ok, false, 'end before start');
assert.equal(parseActivityInput({ title: 'Old', date: '2026-11-01', startTime: '09:00' }, { mayBudget: false, now: NOW }).ok, false, 'past date');
const withBudget = parseActivityInput({ title: 'Retreat', date: '2026-12-05', startTime: '09:00', budgetUgx: '1,500,000' }, { mayBudget: true, now: NOW });
assert.ok(withBudget.ok && withBudget.value.budgetUgx === 1500000);
const noBudget = parseActivityInput({ title: 'Retreat', date: '2026-12-05', startTime: '09:00', budgetUgx: '900' }, { mayBudget: false, now: NOW });
assert.ok(noBudget.ok && noBudget.value.budgetUgx === null, 'budget dropped for people who cannot handle money');
const act = { id: 'a', department_id: 'd', title: 'x', status: 'PENDING' as const, created_by: 'p', starts_at: '2026-12-05T06:00:00Z' };
assert.equal(canDecide({ church: churchAccess('PASTOR'), role: 'PASTOR', actorId: 'p', activity: act }).ok, false, 'no self-approval');
assert.equal(canDecide({ church: churchAccess('SUPER_ADMIN'), role: 'SUPER_ADMIN', actorId: 'p', activity: act }).ok, true, 'apostle may');
assert.equal(canDecide({ church: churchAccess('ADMIN'), role: 'ADMIN', actorId: 'z', activity: act }).ok, false, 'admins do not approve');
assert.deepEqual(visibleActivityStatuses(departmentPermissions(none, 'MEMBER', m), none, true), ['APPROVED', 'COMPLETED']);
assert.equal(visibleActivityStatuses(departmentPermissions(none, null, m), none, false), null, 'outsiders see no activities');

// ---------- Phase 3 pure rules ----------
assert.equal(attendanceRate([{ status: 'PRESENT' }, { status: 'ABSENT' }, { status: 'EXCUSED' }]), 0.5, 'excused does not count');
assert.equal(attendanceRate([]), null);
assert.equal(parseMarks([{ userId: 'x', status: 'PRESENT' }], new Set(['y'])).ok, false, 'only members');
assert.equal(normalisePeriod('QUARTERLY', '2026-11-25'), '2026-10-01');
assert.equal(normalisePeriod('MONTHLY', '2026-11-25'), '2026-11-01');
assert.deepEqual(lastMonths(new Date('2026-01-15T00:00:00Z'), 3), ['2025-12-01', '2025-11-01', '2025-10-01']);
assert.equal(initialReqStatus('HEAD', true), 'PENDING_FINANCE');
assert.equal(initialReqStatus('TREASURER', true), 'PENDING_HEAD');
assert.equal(initialReqStatus('TREASURER', false), 'PENDING_FINANCE', 'no head → finance');
const rq = { id: 'r', department_id: 'd', title: 't', amount_ugx: 10, status: 'PENDING_PASTOR' as const, created_by: 'c', head_by: 'h', finance_by: 'f', pastor_by: null };
assert.equal(canActOnReq({ req: rq, actorId: 'f', actorDeptRole: null, church: churchAccess('PASTOR'), isFinanceOfficer: true }).ok, false, 'same person cannot do two stages');
assert.equal(canActOnReq({ req: rq, actorId: 'p', actorDeptRole: null, church: churchAccess('PASTOR'), isFinanceOfficer: false }).ok, true);
assert.equal(canActOnReq({ req: { ...rq, created_by: 'p' }, actorId: 'p', actorDeptRole: null, church: churchAccess('SUPER_ADMIN'), isFinanceOfficer: false }).ok, false, 'never your own');
const perf = computePerformance({ marks: [{ status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'ABSENT' }, { status: 'ABSENT' }], sessions: 1, pastApprovedOrDone: [], monthlyReportPeriods: ['2026-10-01'], today: new Date('2026-11-25T00:00:00Z'), openRequisitions: 0 });
assert.equal(perf.completionRate, null);
assert.equal(perf.score, Math.round(((0.5 * 0.4 + (1 / 3) * 0.3) / 0.7) * 100), 'missing parts are left out, not zero');
assert.equal(computePerformance({ marks: [], sessions: 0, pastApprovedOrDone: [], monthlyReportPeriods: [], today: new Date(), openRequisitions: 0 }).score, null, 'nothing to judge yet');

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
      order: () => q,
      limit: () => q,
      insert: (row: Row | Row[]) => {
        if (Array.isArray(row)) { inserted = row.map((x) => ({ id: x.id || `00000000-0000-4000-9000-${String(tables[t].length + 100 + Math.random() * 1e6 | 0).padStart(12, '0')}`, ...x })); inserted.forEach((x) => tables[t].push(x)); return q; }
        if (t === 'departments' && tables[t].some((r) => r.slug === row.slug)) {
          inserted = null;
          q._err = { code: '23505', message: 'duplicate' };
          return q;
        }
        const r = { id: row.id || `00000000-0000-4000-8000-${String(tables[t].length + 100).padStart(12, '0')}`, ...row };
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
        if (op === 'update') { apply().forEach((r) => Object.assign(r, patch)); return resolve({ error: null }); }
        if (op === 'delete') { const keep = rows().filter((r) => !filters.every((f) => f(r))); tables[t] = keep; return resolve({ error: null }); }
        if (inserted) return resolve({ data: inserted, error: null });
        return resolve({ data: apply().map((r) => ({ ...r })), count: apply().length, error: null });
      },
    };
    return q;
  };
  return { from, rpc: async (name: string, args: Row) => {
    assert.equal(name, 'decide_department_join');
    const request = tables.department_join_requests.find((row) => row.department_id === args.p_department && row.user_id === args.p_user);
    if (!request) return { data: false };
    tables.department_join_requests = tables.department_join_requests.filter((row) => row !== request);
    if (args.p_approve) tables.department_members.push({ department_id: args.p_department, user_id: args.p_user, dept_role: 'MEMBER' });
    return { data: true };
  } };
}

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DEPT = U(1), DEPT2 = U(2);
const users = { apostle: U(10), admin: U(11), head: U(12), member: U(13), outsider: U(14), pastor: U(15), newbie: U(16), treasurer: U(17), headB: U(18) };
const tables: Record<string, Row[]> = {
  users: [
    { id: users.apostle, name: 'Apostle Joshua', role: 'SUPER_ADMIN' },
    { id: users.admin, name: 'Admin A', role: 'ADMIN' },
    { id: users.head, name: 'Head H', role: 'MEMBER' },
    { id: users.member, name: 'Member M', role: 'MEMBER' },
    { id: users.outsider, name: 'Outsider O', role: 'MEMBER' },
    { id: users.pastor, name: 'Ps Grace', role: 'PASTOR' },
    { id: users.newbie, name: 'New N', role: 'MEMBER' },
    { id: users.treasurer, name: 'Treasurer T', role: 'MEMBER' },
    { id: users.headB, name: 'Head B', role: 'MEMBER' },
  ],
  departments: [
    { id: DEPT, slug: 'worship', name: 'Worship', mission: 'Lead worship', core_values: ['Excellence'], responsibilities: ['Rehearse'], accountability: ['Report'], is_active: true, sort_order: 1 },
    { id: DEPT2, slug: 'youth', name: 'Youth', mission: '', core_values: [], responsibilities: [], accountability: [], is_active: true, sort_order: 2 },
  ],
  department_members: [
    { department_id: DEPT, user_id: users.head, dept_role: 'HEAD' },
    { department_id: DEPT, user_id: users.member, dept_role: 'MEMBER' },
    { department_id: DEPT, user_id: users.treasurer, dept_role: 'TREASURER' },
    { department_id: DEPT2, user_id: users.headB, dept_role: 'HEAD' },
  ],
  department_role_permissions: [],
  department_audit: [],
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
  // Directory
  let r = await call(users.member, 'GET');
  assert.equal(r.status, 200);
  assert.equal(r.body.departments.find((d: any) => d.id === DEPT).myRole, 'MEMBER');
  assert.equal(r.body.departments.find((d: any) => d.id === DEPT).head.name, 'Head H');

  // Member: sees overview + leadership, not member list or audit
  r = await call(users.member, 'GET', { id: DEPT });
  assert.equal(r.status, 200);
  assert.equal(r.body.members, null, 'member cannot see member list');
  assert.equal(r.body.audit, null);
  assert.equal(r.body.can['finance.view'], false);
  assert.ok(r.body.leadership.some((l: any) => l.deptRole === 'HEAD'));

  // Outsider: overview only
  r = await call(users.outsider, 'GET', { id: DEPT });
  assert.equal(r.status, 200);
  assert.equal(r.body.amIMember, false);
  assert.equal(r.body.members, null);

  // Head sees everything in own department
  r = await call(users.head, 'GET', { id: DEPT });
  assert.equal(r.body.members.length, 3);
  assert.equal(r.body.can['finance.view'], true);

  // Head edits own department, not another
  r = await call(users.head, 'POST', { action: 'update', id: DEPT, coreValues: ['Excellence', 'Holiness'] });
  assert.equal(r.status, 200);
  assert.deepEqual(tables.departments[0].core_values, ['Excellence', 'Holiness']);
  r = await call(users.head, 'POST', { action: 'update', id: DEPT2, mission: 'Hijack' });
  assert.equal(r.status, 403, 'head limited to own department');
  r = await call(users.head, 'POST', { action: 'update', id: DEPT, isActive: false });
  assert.equal(r.status, 403, 'head cannot archive');
  r = await call(users.head, 'POST', { action: 'update', id: DEPT, name: 'Worship Team', color: '#0f3d2c' });
  assert.equal(r.status, 200, 'Dec 4: head can rename and recolour own department');
  r = await call(users.head, 'POST', { action: 'update', id: DEPT, name: 'Worship' });
  assert.equal(r.status, 200);

  // Head adds a member; cannot appoint treasurer; member cannot add anyone
  r = await call(users.head, 'POST', { action: 'set_member', id: DEPT, userId: users.newbie, deptRole: 'MEMBER' });
  assert.equal(r.status, 200);
  r = await call(users.head, 'POST', { action: 'set_member', id: DEPT, userId: users.newbie, deptRole: 'ASSISTANT_HEAD' });
  assert.equal(r.status, 200, 'Dec 4: head appoints an assistant head');
  r = await call(users.head, 'POST', { action: 'set_member', id: DEPT, userId: users.newbie, deptRole: 'HEAD' });
  assert.equal(r.status, 403, 'head cannot name a new head');
  r = await call(users.head, 'POST', { action: 'set_member', id: DEPT, userId: users.newbie, deptRole: 'MEMBER' });
  assert.equal(r.status, 200);
  r = await call(users.member, 'POST', { action: 'set_member', id: DEPT, userId: users.outsider, deptRole: 'MEMBER' });
  assert.equal(r.status, 403);
  r = await call(users.head, 'POST', { action: 'set_member', id: DEPT2, userId: users.outsider, deptRole: 'MEMBER' });
  assert.equal(r.status, 403, 'head cannot add to another department');

  // Admin names a new head; old head moves to assistant head
  r = await call(users.admin, 'POST', { action: 'set_member', id: DEPT, userId: users.newbie, deptRole: 'HEAD' });
  assert.equal(r.status, 200);
  assert.equal(tables.department_members.find((x) => x.user_id === users.head && x.department_id === DEPT)!.dept_role, 'ASSISTANT_HEAD');
  assert.equal(tables.department_members.filter((x) => x.department_id === DEPT && x.dept_role === 'HEAD').length, 1);

  // Pastor oversight: sees everything, cannot change structure
  r = await call(users.pastor, 'GET', { id: DEPT2 });
  assert.equal(r.body.can['finance.view'], true);
  assert.ok(Array.isArray(r.body.members));
  r = await call(users.pastor, 'POST', { action: 'set_member', id: DEPT2, userId: users.outsider, deptRole: 'MEMBER' });
  assert.equal(r.status, 403);

  // Permissions matrix: admins only; head can't be limited
  r = await call(users.head, 'GET', { view: 'matrix' });
  assert.equal(r.status, 403);
  r = await call(users.admin, 'POST', { action: 'set_permission', deptRole: 'MEMBER', permission: 'members.view', allowed: true });
  assert.equal(r.status, 200);
  r = await call(users.member, 'GET', { id: DEPT });
  assert.ok(Array.isArray(r.body.members), 'member sees list after admin allows it');
  r = await call(users.admin, 'POST', { action: 'set_permission', deptRole: 'HEAD', permission: 'finance.view', allowed: false });
  assert.equal(r.status, 400);

  // Create + duplicate
  r = await call(users.apostle, 'POST', { action: 'create', name: 'Hospitality' });
  assert.equal(r.status, 200);
  r = await call(users.apostle, 'POST', { action: 'create', name: 'hospitality' });
  assert.equal(r.status, 409);
  r = await call(users.head, 'POST', { action: 'create', name: 'Rogue' });
  assert.equal(r.status, 403);

  // Archive hides from members
  r = await call(users.admin, 'POST', { action: 'update', id: DEPT2, isActive: false });
  assert.equal(r.status, 200);
  r = await call(users.member, 'GET');
  assert.ok(!r.body.departments.some((d: any) => d.id === DEPT2));
  r = await call(users.member, 'GET', { id: DEPT2 });
  assert.equal(r.status, 404);

  // Every change is audited
  assert.ok(tables.department_audit.length >= 7, `audit rows: ${tables.department_audit.length}`);
  assert.ok(tables.department_audit.some((x) => x.action === 'member.role_changed'));

  // Pending accounts are blocked
  tables.users.push({ id: U(99), name: 'Pending', role: 'PENDING' });
  r = await call(U(99), 'GET');
  assert.equal(r.status, 403);

  // ---------- Phase 2: activities, approvals, announcements ----------
  tables.department_activities = [];
  tables.department_announcements = [];
  tables.user_notifications = [];
  const kampalaDate = new Date(Date.now() + 3 * 864e5 + 3 * 36e5).toISOString().slice(0, 10);
  // Head of DEPT is now 'newbie'; 'head' is Assistant Head.
  r = await call(users.member, 'POST', { action: 'activity_create', id: DEPT, title: 'Rogue plan', date: kampalaDate, startTime: '10:00' });
  assert.equal(r.status, 403, 'members cannot plan');
  r = await call(users.head, 'POST', { action: 'activity_create', id: DEPT, title: 'Worship night', date: kampalaDate, startTime: '18:00', endTime: '21:00', location: 'Main hall', budgetUgx: '500000' });
  assert.equal(r.status, 200);
  const actId = r.body.id;
  assert.equal(tables.department_activities[0].status, 'PENDING');
  assert.equal(tables.department_activities[0].budget_ugx, null, 'assistant head cannot set a budget by default');
  assert.ok(tables.user_notifications.some((n) => n.user_id === users.pastor && n.link === '/departments/approvals'), 'pastor notified');

  r = await call(users.member, 'GET', { id: DEPT });
  assert.equal(r.body.activities.length, 0, 'members do not see pending activities');
  r = await call(users.pastor, 'GET', { view: 'approvals' });
  assert.equal(r.body.activities.length, 1);
  r = await call(users.head, 'GET', { view: 'approvals' });
  assert.equal(r.status, 403);

  r = await call(users.admin, 'POST', { action: 'activity_decide', id: DEPT, activityId: actId, decision: 'APPROVED' });
  assert.equal(r.status, 403, 'admins do not approve');
  r = await call(users.pastor, 'POST', { action: 'activity_decide', id: DEPT, activityId: actId, decision: 'REJECTED' });
  assert.equal(r.status, 400, 'sending back needs a note');
  r = await call(users.pastor, 'POST', { action: 'activity_decide', id: DEPT, activityId: actId, decision: 'REJECTED', note: 'Please move to Saturday' });
  assert.equal(r.status, 200);
  assert.ok(tables.user_notifications.some((n) => n.user_id === users.head && n.title.startsWith('Changes needed')));

  r = await call(users.head, 'POST', { action: 'activity_update', id: DEPT, activityId: actId, title: 'Worship night (Sat)', date: kampalaDate, startTime: '17:00' });
  assert.equal(r.status, 200);
  assert.equal(tables.department_activities[0].status, 'PENDING', 'resubmitted');
  r = await call(users.pastor, 'POST', { action: 'activity_decide', id: DEPT, activityId: actId, decision: 'APPROVED' });
  assert.equal(r.status, 200);
  assert.ok(tables.user_notifications.some((n) => n.user_id === users.member && n.title.includes('Worship night')), 'members told about approved activity');
  r = await call(users.member, 'GET', { id: DEPT });
  assert.equal(r.body.activities.length, 1, 'members see approved');
  r = await call(users.outsider, 'GET', { id: DEPT });
  assert.deepEqual(r.body.publishedActivities, [], 'internal activities stay internal');
  tables.department_activities[0].visible_to_church = true;
  r = await call(users.outsider, 'GET', { id: DEPT });
  assert.equal(r.body.publishedActivities.length, 1);
  assert.deepEqual(Object.keys(r.body.publishedActivities[0]).sort(), ['description', 'endsAt', 'id', 'location', 'startsAt', 'title']);
  assert.equal(r.body.activities, null, 'public activities omit internal workflow data');
  assert.equal(r.body.announcements, null, 'team announcements stay private');

  const assignment = { action: 'assignment_save', id: DEPT, activityId: actId, userId: users.member, date: kampalaDate, time: '16:30', duty: 'Main entrance' };
  assert.equal((await call(users.member, 'POST', assignment)).status, 403);
  assert.equal((await call(users.admin, 'POST', assignment)).status, 403, 'structure admin has no scheduling authority by default');
  assert.equal((await call(users.headB, 'POST', assignment)).status, 403, 'leadership is department scoped');
  assert.equal((await call(users.head, 'POST', assignment)).status, 200);
  const assignmentId = tables.department_assignments[0].id;
  assert.equal((await call(users.member, 'GET', { id: DEPT })).body.assignments[0].duty, 'Main entrance');
  assert.equal((await call(users.outsider, 'GET', { id: DEPT })).body.assignments, null);

  const response = { action: 'assignment_respond', id: DEPT, activityId: actId, assignmentId, userId: users.member, response: 'CONFIRMED' };
  assert.equal((await call(users.outsider, 'POST', response)).status, 403);
  assert.equal((await call(users.head, 'POST', response)).status, 404, 'leaders cannot respond for another person');
  assert.equal((await call(users.member, 'POST', response)).status, 200);
  assert.equal((await call(users.head, 'GET', { id: DEPT })).body.assignments[0].response, 'CONFIRMED');

  // ---------- Team rota (Dec 2026): leaders add shifts, members sign up / confirm ----------
  const shift = { action: 'shift_save', id: DEPT, title: 'Sunday 1st service', date: kampalaDate, start: '07:30', end: '10:00', location: 'Main hall', slots: 2, repeatWeeks: 3 };
  assert.equal((await call(users.member, 'POST', shift)).status, 403, 'members cannot create shifts');
  assert.equal((await call(users.headB, 'POST', shift)).status, 403, 'other departments cannot create shifts');
  assert.equal((await call(users.head, 'POST', { ...shift, title: '' })).status, 400);
  assert.equal((await call(users.head, 'POST', { ...shift, end: '07:00' })).status, 400, 'end after start');
  assert.equal((await call(users.head, 'POST', { ...shift, slots: 0 })).status, 400);
  r = await call(users.head, 'POST', shift);
  assert.equal(r.status, 200);
  assert.equal(r.body.created, 4, 'repeat weekly for 4 weeks');
  const weekly = tables.department_shifts.filter((x) => x.department_id === DEPT);
  assert.equal(weekly.length, 4);
  assert.ok(weekly.every((x) => x.series_id === weekly[0].series_id));
  assert.equal(Date.parse(weekly[1].starts_at) - Date.parse(weekly[0].starts_at), 7 * 86400000);
  const shiftId = weekly[0].id;
  r = await call(users.member, 'GET', { id: DEPT });
  assert.equal(r.body.shifts.length, 4, 'members see the whole rota');
  assert.equal((await call(users.outsider, 'GET', { id: DEPT })).body.shifts, null, 'outsiders do not see the rota');
  // member signs up; full shifts refuse; can't sign up twice
  assert.equal((await call(users.member, 'POST', { action: 'shift_signup', id: DEPT, shiftId })).status, 200);
  assert.equal((await call(users.member, 'POST', { action: 'shift_signup', id: DEPT, shiftId })).status, 409);
  assert.equal((await call(users.outsider, 'POST', { action: 'shift_signup', id: DEPT, shiftId })).status, 403);
  assert.equal((await call(users.head, 'POST', { action: 'shift_assign', id: DEPT, shiftId, userId: users.treasurer })).status, 200);
  assert.ok(tables.user_notifications.some((n) => n.user_id === users.treasurer && String(n.title).includes('Sunday 1st service')), 'assignee notified');
  assert.equal((await call(users.head, 'POST', { action: 'shift_assign', id: DEPT, shiftId, userId: users.outsider })).status, 400, 'only team members');
  assert.equal((await call(users.member, 'POST', { action: 'shift_assign', id: DEPT, shiftId, userId: users.treasurer })).status, 403);
  const fresh = U(19);
  tables.users.push({ id: fresh, name: 'Fresh F', role: 'MEMBER' });
  tables.department_members.push({ department_id: DEPT, user_id: fresh, dept_role: 'MEMBER' });
  assert.equal((await call(fresh, 'POST', { action: 'shift_signup', id: DEPT, shiftId })).status, 409, 'shift is full (2 of 2)');
  // the assignee declines with a reason; that frees a place
  assert.equal((await call(users.treasurer, 'POST', { action: 'shift_respond', id: DEPT, shiftId, response: 'DECLINED', note: 'Travelling' })).status, 200);
  r = await call(users.head, 'GET', { id: DEPT });
  const s0 = r.body.shifts.find((x: any) => x.id === shiftId);
  assert.equal(s0.people.find((p: any) => p.userId === users.treasurer).status, 'DECLINED');
  assert.equal(s0.people.find((p: any) => p.userId === users.treasurer).note, 'Travelling');
  assert.equal((await call(fresh, 'POST', { action: 'shift_signup', id: DEPT, shiftId })).status, 200, 'a declined place opens up');
  assert.equal((await call(users.member, 'POST', { action: 'shift_respond', id: DEPT, shiftId: weekly[1].id, response: 'CONFIRMED' })).status, 404, 'cannot answer a shift you are not on');
  // leave, edit, delete one / the rest of the series
  assert.equal((await call(fresh, 'POST', { action: 'shift_unassign', id: DEPT, shiftId, userId: users.member })).status, 403, 'members only remove themselves');
  assert.equal((await call(fresh, 'POST', { action: 'shift_unassign', id: DEPT, shiftId })).status, 200);
  assert.equal((await call(users.head, 'POST', { ...shift, shiftId, title: 'Sunday 1st service (ushers)', slots: 3 })).status, 200);
  assert.equal(tables.department_shifts.find((x) => x.id === shiftId).slots, 3);
  assert.equal((await call(users.member, 'POST', { action: 'shift_delete', id: DEPT, shiftId })).status, 403);
  assert.equal((await call(users.head, 'POST', { action: 'shift_delete', id: DEPT, shiftId: weekly[3].id })).status, 200);
  assert.equal(tables.department_shifts.filter((x) => x.department_id === DEPT).length, 3);
  assert.equal((await call(users.head, 'POST', { action: 'shift_delete', id: DEPT, shiftId: weekly[1].id, scope: 'series' })).status, 200);
  assert.equal(tables.department_shifts.filter((x) => x.department_id === DEPT).length, 1, 'this and following weeks removed');
  tables.department_members = tables.department_members.filter((row) => row.user_id !== fresh || row.department_id !== DEPT);

  assert.equal((await call(users.outsider, 'POST', { action: 'join_request', id: DEPT })).status, 200);
  assert.deepEqual((await call(users.member, 'GET', { id: DEPT })).body.joins, null);
  assert.equal((await call(users.outsider, 'GET', { id: DEPT })).body.joins.requested, true);
  const joinDecision = { action: 'join_decide', id: DEPT, userId: users.outsider, approve: true };
  assert.equal((await call(users.member, 'POST', joinDecision)).status, 403);
  assert.equal((await call(users.head, 'POST', joinDecision)).status, 200);
  r = await call(users.outsider, 'GET', { id: DEPT });
  assert.equal(r.body.amIMember, true);
  assert.deepEqual(r.body.assignments, [], 'new teammates only see their own assignments');
  assert.equal((await call(users.outsider, 'POST', response)).status, 404, 'teammates cannot respond for another member');
  tables.department_members = tables.department_members.filter((row) => row.user_id !== users.outsider || row.department_id !== DEPT);

  r = await call(users.head, 'POST', { action: 'activity_update', id: DEPT, activityId: actId, title: 'Sneaky change', date: kampalaDate, startTime: '17:00' });
  assert.equal(r.status, 403, 'approved activities cannot be edited');
  r = await call(users.head, 'POST', { action: 'activity_complete', id: DEPT, activityId: actId });
  assert.equal(r.status, 403, 'cannot complete before it starts');
  r = await call(users.member, 'POST', { action: 'activity_cancel', id: DEPT, activityId: actId });
  assert.equal(r.status, 403);
  r = await call(users.head, 'POST', { action: 'activity_cancel', id: DEPT, activityId: actId, note: 'Venue unavailable' });
  assert.equal(r.status, 200);
  assert.ok(tables.user_notifications.some((n) => n.title.startsWith('Cancelled')));
  assert.deepEqual((await call(users.member, 'GET', { id: DEPT })).body.assignments, []);
  assert.equal((await call(users.member, 'POST', response)).status, 409);

  // Pastor cannot approve their own (pastor joins as head of DEPT2? use apostle instead): apostle can.
  tables.department_members.push({ department_id: DEPT, user_id: users.pastor, dept_role: 'SECRETARY' });
  r = await call(users.pastor, 'POST', { action: 'activity_create', id: DEPT, title: 'Pastor plan', date: kampalaDate, startTime: '08:00' });
  const own = r.body.id;
  r = await call(users.pastor, 'POST', { action: 'activity_decide', id: DEPT, activityId: own, decision: 'APPROVED' });
  assert.equal(r.status, 403, 'no self-approval');
  r = await call(users.apostle, 'POST', { action: 'activity_decide', id: DEPT, activityId: own, decision: 'APPROVED' });
  assert.equal(r.status, 200);

  // Announcements
  r = await call(users.member, 'POST', { action: 'announcement_post', id: DEPT, title: 'Hi all' });
  assert.equal(r.status, 403, 'members cannot post by default');
  const before = tables.user_notifications.length;
  r = await call(users.head, 'POST', { action: 'announcement_post', id: DEPT, title: 'Rehearsal moved', body: 'Now at 5pm', pinned: true });
  assert.equal(r.status, 200);
  assert.ok(tables.user_notifications.length > before, 'members notified');
  assert.equal(tables.department_announcements[0].public_announcement_id, undefined, 'posts stay private by default');
  r = await call(users.member, 'GET', { id: DEPT });
  assert.equal(r.body.announcements[0].title, 'Rehearsal moved');
  assert.equal(r.body.announcements[0].isPublic, false);
  r = await call(users.outsider, 'GET', { id: DEPT });
  assert.equal(r.body.announcements, null, 'outsiders do not see announcements');
  r = await call(users.member, 'POST', { action: 'announcement_delete', id: DEPT, announcementId: tables.department_announcements[0].id });
  assert.equal(r.status, 403);
  r = await call(users.head, 'POST', { action: 'announcement_delete', id: DEPT, announcementId: tables.department_announcements[0].id });
  assert.equal(r.status, 200);
  assert.ok(tables.department_audit.some((x) => x.action === 'activity.approved') && tables.department_audit.some((x) => x.action === 'announcement.deleted'));
  r = await call(users.head, 'POST', { action: 'announcement_post', id: DEPT, title: 'Church update', audience: 'public' });
  assert.equal(r.status, 403, 'a department poster without the Head role cannot publish');
  r = await call(users.newbie, 'POST', { action: 'announcement_post', id: DEPT, title: 'Church update', audience: 'public' });
  assert.equal(r.status, 200, 'the Head can publish');
  assert.match(tables.department_announcements[0].public_announcement_id, /^[0-9a-f-]{36}$/);
  r = await call(users.newbie, 'GET', { id: DEPT });
  assert.equal(r.body.announcements[0].isPublic, true);
  r = await call(users.apostle, 'POST', { action: 'announcement_post', id: DEPT, title: 'Church-wide update', audience: 'public' });
  assert.equal(r.status, 200, 'a Super Admin can publish without a department Head assignment');

  // ---------- Phase 3: attendance, reports, requisitions ----------
  tables.department_attendance_sessions = [];
  tables.department_attendance = [];
  tables.department_reports = [];
  tables.department_requisitions = [];
  const finUser = U(20);
  tables.users.push({ id: finUser, name: 'Finance F', role: 'FINANCE' });
  const today = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
  const deptMembers = () => tables.department_members.filter((x) => x.department_id === DEPT).map((x) => x.user_id);

  // Attendance (pastor is SECRETARY of DEPT from Phase 2 tests; members cannot record)
  r = await call(users.member, 'POST', { action: 'attendance_save', id: DEPT, title: 'Rehearsal', heldOn: today, marks: [{ userId: users.member, status: 'PRESENT' }] });
  assert.equal(r.status, 403);
  r = await call(users.head, 'POST', { action: 'attendance_save', id: DEPT, title: 'Rehearsal', heldOn: today, marks: [{ userId: users.outsider, status: 'PRESENT' }] });
  assert.equal(r.status, 400, 'outsiders cannot be marked');
  r = await call(users.head, 'POST', { action: 'attendance_save', id: DEPT, title: 'Rehearsal', heldOn: today, marks: deptMembers().map((u, i) => ({ userId: u, status: i % 2 ? 'ABSENT' : 'PRESENT' })) });
  assert.equal(r.status, 200);
  const sess = r.body.id;
  r = await call(users.member, 'GET', { id: DEPT });
  // An admin let Members see the member list earlier, so they see session totals but never anyone's marks.
  assert.ok(r.body.attendance.every((x: any) => x.marks === undefined), 'members never see other people’s marks');
  assert.ok(r.body.myAttendance && r.body.myAttendance.sessions.length === 1, 'members see their own');
  r = await call(users.head, 'GET', { id: DEPT });
  assert.equal(r.body.attendance[0].present + r.body.attendance[0].absent, deptMembers().length);
  r = await call(users.head, 'POST', { action: 'attendance_save', id: DEPT, sessionId: sess, title: 'Rehearsal', heldOn: today, marks: deptMembers().map((u) => ({ userId: u, status: 'PRESENT' })) });
  assert.equal(r.status, 200);
  assert.equal(tables.department_attendance.filter((x) => x.session_id === sess && x.status === 'PRESENT').length, deptMembers().length, 'edit replaces marks');

  // Reports
  r = await call(users.member, 'POST', { action: 'report_submit', id: DEPT, periodType: 'MONTHLY', periodStart: today, summary: 'A good month of worship.' });
  assert.equal(r.status, 403);
  r = await call(users.head, 'POST', { action: 'report_submit', id: DEPT, periodType: 'MONTHLY', periodStart: today, summary: 'Short' });
  assert.equal(r.status, 400, 'summary too short');
  r = await call(users.head, 'POST', { action: 'report_submit', id: DEPT, periodType: 'MONTHLY', periodStart: today, summary: 'A good month of worship.', challenges: 'Sound system' });
  assert.equal(r.status, 200);
  const repId = r.body.id;
  assert.ok(tables.user_notifications.some((n) => n.user_id === users.apostle && n.title.startsWith('Report to review')));
  r = await call(users.member, 'GET', { id: DEPT });
  assert.equal(r.body.reports, null, 'members do not see reports');
  r = await call(users.head, 'POST', { action: 'report_review', id: DEPT, reportId: repId, decision: 'REVIEWED' });
  assert.equal(r.status, 403, 'heads do not review');
  r = await call(users.apostle, 'POST', { action: 'report_review', id: DEPT, reportId: repId, decision: 'RETURNED' });
  assert.equal(r.status, 400, 'returning needs a note');
  r = await call(users.apostle, 'POST', { action: 'report_review', id: DEPT, reportId: repId, decision: 'RETURNED', note: 'Add attendance numbers' });
  assert.equal(r.status, 200);
  r = await call(users.head, 'POST', { action: 'report_submit', id: DEPT, reportId: repId, periodType: 'MONTHLY', periodStart: today, summary: 'A good month of worship. 18 of 22 attended.' });
  assert.equal(r.status, 200);
  assert.equal(tables.department_reports[0].status, 'SUBMITTED', 'resubmitted');
  r = await call(users.apostle, 'POST', { action: 'report_review', id: DEPT, reportId: repId, decision: 'REVIEWED' });
  assert.equal(r.status, 200);

  // Requisitions: Treasurer → Head → Finance → Pastor → Paid
  r = await call(users.member, 'POST', { action: 'req_create', id: DEPT, title: 'Strings', amountUgx: '50000' });
  assert.equal(r.status, 403, 'members cannot raise');
  r = await call(users.treasurer, 'POST', { action: 'req_create', id: DEPT, title: 'New microphones', amountUgx: '1,200,000', purpose: 'Two wireless mics' });
  assert.equal(r.status, 200);
  const reqId = r.body.id;
  const reqRow = () => tables.department_requisitions.find((x) => x.id === reqId)!;
  assert.equal(reqRow().status, 'PENDING_HEAD');
  r = await call(users.member, 'GET', { id: DEPT });
  assert.equal(r.body.requisitions, null, 'members do not see money');
  r = await call(users.treasurer, 'POST', { action: 'req_decide', id: DEPT, requisitionId: reqId, decision: 'APPROVE' });
  assert.equal(r.status, 403, 'not your own');
  r = await call(finUser, 'POST', { action: 'req_decide', id: DEPT, requisitionId: reqId, decision: 'APPROVE' });
  assert.equal(r.status, 403, 'finance waits for the head');
  r = await call(users.newbie, 'POST', { action: 'req_decide', id: DEPT, requisitionId: reqId, decision: 'APPROVE' });
  assert.equal(r.status, 200);
  assert.equal(reqRow().status, 'PENDING_FINANCE');
  r = await call(users.newbie, 'GET', { view: 'approvals' });
  assert.ok(!r.body.requisitions.some((x: any) => x.id === reqId), 'head no longer sees it');
  r = await call(finUser, 'GET', { view: 'approvals' });
  assert.ok(r.body.requisitions.some((x: any) => x.id === reqId), 'finance sees it');
  r = await call(finUser, 'POST', { action: 'req_decide', id: DEPT, requisitionId: reqId, decision: 'APPROVE', note: 'Within budget' });
  assert.equal(r.status, 200);
  assert.equal(reqRow().status, 'PENDING_PASTOR');
  r = await call(users.newbie, 'POST', { action: 'req_decide', id: DEPT, requisitionId: reqId, decision: 'APPROVE' });
  assert.equal(r.status, 403, 'head cannot give final approval');
  r = await call(users.pastor, 'POST', { action: 'req_decide', id: DEPT, requisitionId: reqId, decision: 'APPROVE' });
  assert.equal(r.status, 200);
  assert.equal(reqRow().status, 'APPROVED');
  r = await call(users.treasurer, 'POST', { action: 'req_paid', id: DEPT, requisitionId: reqId, reference: 'MM123' });
  assert.equal(r.status, 403, 'only finance pays');
  r = await call(finUser, 'POST', { action: 'req_paid', id: DEPT, requisitionId: reqId });
  assert.equal(r.status, 400, 'reference needed');
  r = await call(finUser, 'POST', { action: 'req_paid', id: DEPT, requisitionId: reqId, reference: 'MTN-88231' });
  assert.equal(r.status, 200);
  assert.equal(reqRow().status, 'PAID');
  assert.ok(tables.user_notifications.some((n) => n.user_id === users.treasurer && n.title.startsWith('Paid:')));

  // Head raises → skips head stage; finance sends back; resubmit
  r = await call(users.newbie, 'POST', { action: 'req_create', id: DEPT, title: 'Choir robes', amountUgx: 3000000 });
  const r2 = r.body.id;
  assert.equal(tables.department_requisitions.find((x) => x.id === r2)!.status, 'PENDING_FINANCE');
  r = await call(finUser, 'POST', { action: 'req_decide', id: DEPT, requisitionId: r2, decision: 'REJECT', note: 'Over budget, please get two quotes' });
  assert.equal(r.status, 200);
  r = await call(users.treasurer, 'POST', { action: 'req_resubmit', id: DEPT, requisitionId: r2, title: 'Choir robes', amountUgx: 2500000 });
  assert.equal(r.status, 403, 'only the person who raised it resubmits');
  r = await call(users.newbie, 'POST', { action: 'req_resubmit', id: DEPT, requisitionId: r2, title: 'Choir robes', amountUgx: 2500000 });
  assert.equal(r.status, 200);
  assert.equal(tables.department_requisitions.find((x) => x.id === r2)!.amount_ugx, 2500000);

  // Approvals & performance access
  r = await call(users.member, 'GET', { view: 'approvals' });
  assert.equal(r.status, 403);
  r = await call(users.member, 'GET', { view: 'performance' });
  assert.equal(r.status, 403);
  r = await call(users.pastor, 'GET', { view: 'performance' });
  assert.equal(r.status, 200);
  assert.ok(r.body.departments.length >= 1);
  r = await call(users.head, 'GET', { id: DEPT });
  assert.ok(r.body.performance && r.body.performance.sessions >= 1);
  assert.ok(tables.department_audit.some((x) => x.action === 'requisition.paid') && tables.department_audit.some((x) => x.action === 'report.reviewed') && tables.department_audit.some((x) => x.action === 'attendance.recorded'));

  // Dec 4: the Head (now users.newbie) can delete mistakes and cancel requests; others cannot.
  const kd = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
  r = await call(users.newbie, 'POST', { action: 'activity_create', id: DEPT, title: 'Typo plan', date: kd, startTime: '10:00' });
  assert.equal(r.status, 200);
  const typoId = r.body.id || tables.department_activities.find((x) => x.title === 'Typo plan')!.id;
  r = await call(users.member, 'POST', { action: 'activity_delete', id: DEPT, activityId: typoId });
  assert.equal(r.status, 403, 'members cannot delete activities');
  r = await call(users.head, 'POST', { action: 'activity_delete', id: DEPT, activityId: typoId });
  assert.equal(r.status, 403, 'assistant head cannot delete activities');
  r = await call(users.newbie, 'POST', { action: 'activity_delete', id: DEPT, activityId: typoId });
  assert.equal(r.status, 200, 'head deletes a pending activity');
  assert.ok(!tables.department_activities.some((x) => x.id === typoId));
  const approved = tables.department_activities.find((x) => x.department_id === DEPT && (x.status === 'APPROVED' || x.status === 'COMPLETED'));
  if (approved) {
    r = await call(users.newbie, 'POST', { action: 'activity_delete', id: DEPT, activityId: approved.id });
    assert.equal(r.status, 400, 'approved/done activities stay as history');
  }

  r = await call(users.newbie, 'POST', { action: 'report_submit', id: DEPT, periodType: 'SPECIAL', periodStart: kd.slice(0, 8) + '01', title: 'Duplicate report', summary: 'Written twice by mistake.' });
  assert.equal(r.status, 200);
  const dupId = r.body.id;
  r = await call(users.head, 'POST', { action: 'report_delete', id: DEPT, reportId: dupId });
  assert.equal(r.status, 403, 'assistant head cannot delete reports');
  r = await call(users.newbie, 'POST', { action: 'report_delete', id: DEPT, reportId: dupId });
  assert.equal(r.status, 200, 'head deletes an unreviewed report');
  const reviewed = tables.department_reports.find((x) => x.department_id === DEPT && x.status === 'REVIEWED');
  if (reviewed) {
    r = await call(users.newbie, 'POST', { action: 'report_delete', id: DEPT, reportId: reviewed.id });
    assert.equal(r.status, 403, 'reviewed reports: admins only');
  }

  r = await call(users.treasurer, 'POST', { action: 'req_create', id: DEPT, title: 'Extra cables', amountUgx: 120000 });
  assert.equal(r.status, 200);
  const cablesId = r.body.id;
  r = await call(users.member, 'POST', { action: 'req_cancel', id: DEPT, requisitionId: cablesId });
  assert.equal(r.status, 403, 'members cannot cancel others\' requests');
  r = await call(users.newbie, 'POST', { action: 'req_cancel', id: DEPT, requisitionId: cablesId });
  assert.equal(r.status, 200, 'head cancels a pending request in their department');

  // Dec 4: Heads can search people to add (the chat picker was admin-only, so they saw nothing).
  r = await call(users.head, 'GET', { id: DEPT, view: 'people', q: 'outs' });
  assert.equal(r.status, 200, 'head can search people');
  assert.deepEqual(r.body.people.map((p: any) => p.name), ['Outsider O']);
  r = await call(users.head, 'GET', { id: DEPT, view: 'people', q: 'o' });
  assert.deepEqual(r.body.people, [], 'needs 2 letters');
  r = await call(users.member, 'GET', { id: DEPT, view: 'people', q: 'outs' });
  assert.equal(r.status, 403, 'plain members cannot search to add');
  r = await call(users.headB, 'GET', { id: DEPT, view: 'people', q: 'outs' });
  assert.equal(r.status, 403, 'a Head of another department cannot add here');
  r = await call(users.apostle, 'GET', { id: DEPT, view: 'people', q: 'head' });
  assert.equal(r.status, 200, 'super admin can search');

  // Profile names can differ from the account name, and only verified links can be selected.
  const profileAccount = U(501);
  tables.users.push({ id: profileAccount, name: 'Margaret N', email: 'profile@example.test', role: 'MEMBER' });
  tables.users.push({ id: U(502), name: 'Pending N', role: 'PENDING' });
  tables.users.push({ id: U(503), name: 'Unverified N', role: 'MEMBER' });
  tables.members = [{ id: U(504), first_name: 'Maggie', last_name: 'Sample', email: 'membership@example.test' }];
  tables.user_member_links = [
    { user_id: profileAccount, member_id: U(504), status: 'verified' },
    { user_id: U(502), member_id: U(504), status: 'verified' },
    { user_id: U(503), member_id: U(504), status: 'pending' },
  ];
  for (const q of ['Maggie Sample', 'Sample Maggie', 'Maggie']) {
    r = await call(users.head, 'GET', { id: DEPT, view: 'people', q });
    assert.deepEqual(r.body.people, [{ id: profileAccount, name: 'Maggie Sample' }]);
  }
  r = await call(users.head, 'GET', { id: DEPT, view: 'people', q: 'PROFILE@example.test' });
  assert.deepEqual(r.body.people, [{ id: profileAccount, name: 'Margaret N' }]);
  r = await call(users.head, 'GET', { id: DEPT, view: 'people', q: 'MEMBERSHIP@example.test' });
  assert.deepEqual(r.body.people, [{ id: profileAccount, name: 'Maggie Sample' }]);
  r = await call(users.head, 'GET', { id: DEPT, view: 'people', q: 'profile@' });
  assert.deepEqual(r.body.people, []);

  // Dec 4: report receipts — guards before any upload.
  const receiptRepId = tables.department_reports[0].id;
  r = await call(users.member, 'POST', { action: 'report_attach', id: DEPT, reportId: receiptRepId, mime: 'image/jpeg', dataBase64: 'aGk=' });
  assert.equal(r.status, 403, 'members cannot attach to reports');
  r = await call(users.pastor, 'POST', { action: 'report_attach', id: DEPT, reportId: receiptRepId, mime: 'text/html', dataBase64: 'aGk=' });
  assert.equal(r.status, 400, 'only photos or PDFs');
  r = await call(users.pastor, 'POST', { action: 'report_attach_remove', id: DEPT, reportId: receiptRepId, attachmentId: 'bm9wZQ' });
  assert.equal(r.status, 404, 'removing a missing file says so');
  r = await call(users.head, 'GET', { id: DEPT });
  assert.ok(Array.isArray(r.body.reports[0].attachments), 'reports carry an attachments list');

  console.log('departments smoke: ok');
};
run().catch((e) => { console.error(e); process.exit(1); });
