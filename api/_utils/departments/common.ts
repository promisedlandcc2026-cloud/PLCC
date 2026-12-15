import { DEPARTMENT_OVERSIGHT_ROLES } from './access.js';
/** Shared server helpers for PLCC Core Departments (Phases 1–3). */
import { buildMatrix, cleanPermissions, isDeptRole, type CustomRole, type DeptRole, type Matrix } from './access.js';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isMissingTable(error: any): boolean {
  const msg = String(error?.message || error?.code || '').toLowerCase();
  return msg.includes('42p01') || msg.includes('pgrst205') || msg.includes('does not exist') || msg.includes('could not find the table');
}

/** Church-wide rights, plus (Dec 4 2026) one department's own overrides when departmentId is given. */
export async function loadMatrix(admin: any, departmentId?: string): Promise<Matrix> {
  const { data } = await admin.from('department_role_permissions').select('dept_role, permission, allowed');
  if (!departmentId) return buildMatrix(data || []);
  return buildMatrix(data || [], await loadDeptOverrides(admin, departmentId));
}

/** This department's own rights overrides. Empty (not an error) until the Dec 4 SQL is run. */
export async function loadDeptOverrides(admin: any, departmentId: string): Promise<{ dept_role: string; permission: string; allowed: boolean }[]> {
  try {
    const { data, error } = await admin.from('department_role_overrides').select('dept_role, permission, allowed').eq('department_id', departmentId);
    return error ? [] : data || [];
  } catch {
    return [];
  }
}

/** Roles this department added itself. null = the Dec 4 SQL hasn't been run yet. */
export async function loadCustomRoles(admin: any, departmentId: string): Promise<CustomRole[] | null> {
  try {
    const { data, error } = await admin
      .from('department_custom_roles')
      .select('id, label, permissions, sort')
      .eq('department_id', departmentId)
      .order('sort')
      .order('created_at');
    if (error) return null;
    return (data || []).map((r: any) => ({ id: r.id, label: r.label, permissions: cleanPermissions(r.permissions) }));
  } catch {
    return null;
  }
}

type DepartmentMemberRow = {
  user_id: string;
  dept_role: string;
  title: string | null;
  joined_at: string;
  custom_role_id: string | null;
  acting_head_until?: string | null;
};

export function effectiveDepartmentRole(row?: Pick<DepartmentMemberRow, 'dept_role' | 'acting_head_until'>): DeptRole | null {
  if (row?.dept_role === 'ASSISTANT_HEAD' && row.acting_head_until && Date.parse(row.acting_head_until) > Date.now()) {
    return 'HEAD';
  }
  return row && isDeptRole(row.dept_role) ? row.dept_role : null;
}

/** Department members, with optional columns for installations awaiting migrations. */
export async function loadMemberRows(admin: any, departmentId: string): Promise<DepartmentMemberRow[]> {
  const base = 'user_id, dept_role, title, joined_at';
  const current = await admin.from('department_members')
    .select(base + ', custom_role_id, acting_head_until').eq('department_id', departmentId);
  if (!current.error) return current.data || [];
  const withRole = await admin.from('department_members').select(base + ', custom_role_id').eq('department_id', departmentId);
  if (!withRole.error) return withRole.data || [];
  const withActingHead = await admin.from('department_members').select(base + ', acting_head_until').eq('department_id', departmentId);
  if (!withActingHead.error) return (withActingHead.data || []).map((m: any) => ({ ...m, custom_role_id: null }));
  const { data, error } = await admin.from('department_members').select(base).eq('department_id', departmentId);
  if (error) throw error;
  return (data || []).map((m: any) => ({ ...m, custom_role_id: null }));
}

export async function audit(admin: any, departmentId: string | null, actorId: string, action: string, details: Record<string, unknown>) {
  try {
    await admin.from('department_audit').insert({ department_id: departmentId, actor_id: actorId, action, details });
  } catch {
    /* audit must never block the change itself */
  }
}

export async function namesFor(admin: any, ids: string[]): Promise<Map<string, { name: string; role: string | null }>> {
  const map = new Map<string, { name: string; role: string | null }>();
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return map;
  const { data } = await admin.from('users').select('id, name, role').in('id', unique);
  for (const u of data || []) map.set(u.id, { name: u.name || 'Member', role: u.role || null });
  return map;
}

export const PHASE2_MSG = 'Activities are not set up yet. Run supabase/migrations/plcc_departments_phase2.sql in Supabase first.';
export const ACT_COLS = 'id, department_id, title, description, location, starts_at, ends_at, budget_ugx, status, created_by, decided_by, decided_at, decision_note, completion_note, created_at, updated_at';

/** Bell notifications (type 'department'), one batch insert. Never blocks the change. */
export async function notifyMany(admin: any, userIds: string[], actorId: string, n: { title: string; body?: string; link: string; sourceId?: string }) {
  const ids = [...new Set(userIds.filter((id) => id && id !== actorId && UUID.test(id)))];
  if (!ids.length) return;
  try {
    const rows = ids.map((user_id) => ({
      user_id,
      type: 'department',
      title: n.title.slice(0, 200),
      body: n.body ? n.body.slice(0, 500) : null,
      link: n.link,
      source_id: n.sourceId && UUID.test(n.sourceId) ? n.sourceId : null,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await admin.from('user_notifications').insert(rows.slice(i, i + 500));
      if (error) { console.error('[departments] notify failed:', error.message); return; }
    }
  } catch (e: any) {
    console.error('[departments] notify error:', e?.message || e);
  }
}

export async function oversightIds(admin: any): Promise<string[]> {
  const { data } = await admin.from('users').select('id, role').in('role', DEPARTMENT_OVERSIGHT_ROLES);
  return (data || []).map((u: any) => u.id);
}

export async function deptMemberIds(admin: any, departmentId: string, roles?: string[]): Promise<string[]> {
  if (roles?.includes('HEAD')) {
    const members = await loadMemberRows(admin, departmentId);
    return members.filter((member) => roles.includes(member.dept_role) || effectiveDepartmentRole(member) === 'HEAD')
      .map((member) => member.user_id);
  }
  const { data } = await admin.from('department_members').select('user_id, dept_role').eq('department_id', departmentId);
  return (data || []).filter((m: any) => !roles || roles.includes(m.dept_role)).map((m: any) => m.user_id);
}

export function shapeActivity(a: any, names: Map<string, { name: string }>, showMoney: boolean) {
  return {
    id: a.id,
    departmentId: a.department_id,
    title: a.title,
    description: a.description || '',
    location: a.location || '',
    startsAt: a.starts_at,
    endsAt: a.ends_at || null,
    budgetUgx: showMoney ? (a.budget_ugx ?? null) : null,
    status: a.status,
    visibleToChurch: a.visible_to_church === true,
    createdBy: a.created_by,
    createdByName: names.get(a.created_by)?.name || 'Someone',
    decidedByName: a.decided_by ? names.get(a.decided_by)?.name || 'A Pastor' : null,
    decidedAt: a.decided_at || null,
    decisionNote: a.decision_note || null,
    completionNote: a.completion_note || null,
  };
}

