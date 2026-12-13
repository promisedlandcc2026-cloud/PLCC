/** Dec 4 2026: per-department rights, custom roles, Super Admin full rights, receipts wiring. Run: npx tsx scripts/departments-roles-smoke.ts */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEPT_PERMISSIONS, buildMatrix, churchAccess, cleanPermissions, departmentPermissions } from '../api/_utils/departments/access.js';
import { handleRolesAction } from '../api/_utils/departments/roles.js';

// Super Admin: every right in every department, even without a department role.
const superAdmin = churchAccess('SUPER_ADMIN');
const sa = departmentPermissions(superAdmin, null, buildMatrix([]));
for (const p of DEPT_PERMISSIONS) assert.equal(sa[p], true, `super admin has ${p}`);
// Pastors still oversee (no planning) — unchanged.
const pastor = departmentPermissions(churchAccess('PASTOR'), null, buildMatrix([]));
assert.equal(pastor['activities.plan'], false, 'pastor oversees, does not plan');
assert.equal(pastor['finance.view'], true, 'pastor sees money');

// Department overrides sit on top of church-wide ones; the Head can never lose a right.
const church = [{ dept_role: 'SECRETARY', permission: 'activities.plan', allowed: false }];
const dept = [
  { dept_role: 'SECRETARY', permission: 'activities.plan', allowed: true },
  { dept_role: 'MEMBER', permission: 'attendance.record', allowed: true },
  { dept_role: 'HEAD', permission: 'finance.view', allowed: false },
];
const m = buildMatrix(church, dept);
assert.equal(m.SECRETARY.has('activities.plan'), true, 'department override wins over church-wide');
assert.equal(m.MEMBER.has('attendance.record'), true, 'department can give members a right');
assert.equal(m.HEAD.has('finance.view'), true, 'head keeps every right');
assert.equal(buildMatrix(church).SECRETARY.has('activities.plan'), false, 'church-wide override still applies elsewhere');

// Custom role rights are added on top of the member's normal role.
const member = churchAccess('MEMBER');
const withRole = departmentPermissions(member, 'MEMBER', buildMatrix([]), ['activities.plan', 'attendance.record']);
assert.equal(withRole['activities.plan'], true);
assert.equal(withRole['attendance.record'], true);
assert.equal(withRole['finance.view'], false);
// Not in the department → custom rights do nothing.
assert.equal(departmentPermissions(member, null, buildMatrix([]), ['activities.plan'])['activities.plan'], false);
assert.deepEqual(cleanPermissions(['activities.plan', 'nope', 'activities.plan']), ['activities.plan']);

// Roles actions: guards (no database calls needed for these).
const base = { admin: {} as any, me: 'u1', id: '00000000-0000-0000-0000-000000000001', myRole: null, body: {}, roles: [], members: [] };
(async () => {
  assert.equal(await handleRolesAction('activity_create', { ...base, church: churchAccess('ADMIN') }), null, 'other actions pass through');
  const notAdmin = await handleRolesAction('role_create', { ...base, church: churchAccess('MEMBER'), body: { label: 'Coordinator' } });
  assert.equal(notAdmin?.[0], 403, 'plain members cannot create roles');
  const noSetup = await handleRolesAction('role_create', { ...base, church: churchAccess('ADMIN'), roles: null, body: { label: 'Coordinator' } });
  assert.equal(noSetup?.[0], 503, 'clear setup message before the SQL is run');
  const badName = await handleRolesAction('role_create', { ...base, church: churchAccess('ADMIN'), body: { label: 'x' } });
  assert.equal(badName?.[0], 400, 'role name must be 2–40 characters');
  const builtInName = await handleRolesAction('role_create', { ...base, church: churchAccess('ADMIN'), body: { label: 'secretary' } });
  assert.equal(builtInName?.[0], 400, 'cannot reuse a built-in role name');
  const headLock = await handleRolesAction('dept_permission_set', { ...base, church: churchAccess('ADMIN'), body: { deptRole: 'HEAD', permission: 'finance.view', allowed: false } });
  assert.equal(headLock?.[0], 400, 'head rights are locked');
  // Dec 4: the department's own Head manages roles & rights (reaches the setup check = guard passed).
  const headCreates = await handleRolesAction('role_create', { ...base, church: churchAccess('MEMBER'), myRole: 'HEAD', roles: null, body: { label: 'Coordinator' } });
  assert.equal(headCreates?.[0], 503, 'head may create roles');
  const asstCreates = await handleRolesAction('role_create', { ...base, church: churchAccess('MEMBER'), myRole: 'ASSISTANT_HEAD', roles: null, body: { label: 'Coordinator' } });
  assert.equal(asstCreates?.[0], 403, 'assistant head may not');
  const headRights = await handleRolesAction('dept_permission_set', { ...base, church: churchAccess('MEMBER'), myRole: 'HEAD', body: { deptRole: 'HEAD', permission: 'finance.view', allowed: false } });
  assert.equal(headRights?.[0], 400, 'head passes the guard but still cannot limit the Head');

  // Receipts are wired in the requisition actions and shown only through private links.
  const p3 = readFileSync(new URL('../api/_utils/departments/phase3.ts', import.meta.url), 'utf8');
  assert.match(p3, /action === 'req_receipt' \|\| action === 'req_receipt_remove'/);
  assert.match(p3, /createSignedUrls\(/);
  // Dec 13 2026: receipts allowed from the moment it is raised (up to 5), never on cancelled ones.
  assert.match(p3, /req\.status === 'CANCELLED'/);
  assert.match(p3, /REQ_MAX_RECEIPTS = 5/);
  const sql = readFileSync(new URL('../supabase/migrations/plcc_departments_roles_receipts.sql', import.meta.url), 'utf8');
  assert.match(sql, /'department-receipts', 'department-receipts', false/, 'receipt bucket is private');
  console.log('departments roles smoke: ok');
})().catch((e) => { console.error(e); process.exit(1); });
