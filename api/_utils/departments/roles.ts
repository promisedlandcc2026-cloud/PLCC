/**
 * PLCC departments — roles & rights per department (Dec 4 2026).
 *
 * - Rights per role for THIS department (overrides the church-wide defaults), set in the
 *   department's Settings tab. The Head always keeps every right.
 * - Custom roles a department adds itself (e.g. "Coordinator"), each with its own rights.
 *   A member keeps their normal role (Member, Secretary, …) and can also hold one custom
 *   role; its rights are added on top.
 *
 * Needs supabase/migrations/plcc_departments_roles_receipts.sql. Before it runs, these
 * actions answer with a clear "run the setup" message and nothing else changes.
 */
import {
  DEPT_PERMISSION_LABELS,
  DEPT_ROLE_LABELS,
  cleanPermissions,
  isDeptPermission,
  isDeptRole,
  type ChurchAccess,
  type CustomRole,
  type DeptRole,
} from './access.js';
import { UUID, audit, isMissingTable } from './common.js';

export const ROLES_SETUP_MSG = 'Custom roles and per-department rights need a one-time setup. Run supabase/migrations/plcc_departments_roles_receipts.sql in Supabase first.';
const MAX_CUSTOM_ROLES = 20;

type Ctx = {
  admin: any;
  me: string;
  id: string;
  church: ChurchAccess;
  myRole: DeptRole | null;
  body: any;
  roles: CustomRole[] | null;
  members: { user_id: string; dept_role: string; custom_role_id: string | null }[];
};
type Result = [number, Record<string, unknown>] | null;

const ACTIONS = new Set(['dept_permission_set', 'dept_permission_reset', 'role_create', 'role_update', 'role_delete', 'member_custom_role']);

function cleanLabel(v: unknown): string | null {
  const label = String(v ?? '').trim().replace(/\s+/g, ' ');
  return label.length >= 2 && label.length <= 40 ? label : null;
}

export async function handleRolesAction(action: string, ctx: Ctx): Promise<Result> {
  if (!ACTIONS.has(action)) return null;
  const { admin, me, id, church, myRole, body } = ctx;
  const now = new Date().toISOString();
  // Dec 4 2026: the department's own Head manages its roles and rights too (admins everywhere).
  const adminOnly = (): Result => (church.isStructureAdmin || church.isFullRights || myRole === 'HEAD' ? null : [403, { ok: false, error: 'Only the Head or an admin changes roles and rights.' }]);
  const setup = (e: any): Result => (isMissingTable(e) || String(e?.message || '').includes('custom_role_id') ? [503, { ok: false, setupNeeded: true, error: ROLES_SETUP_MSG }] : null);

  try {
    if (action === 'dept_permission_set') {
      const deny = adminOnly();
      if (deny) return deny;
      const { deptRole, permission, allowed } = body;
      if (!isDeptRole(deptRole) || !isDeptPermission(permission) || typeof allowed !== 'boolean') return [400, { ok: false, error: 'Choose a role and a right.' }];
      if (deptRole === 'HEAD') return [400, { ok: false, error: 'The Head always has every right in their department.' }];
      const { error } = await admin
        .from('department_role_overrides')
        .upsert({ department_id: id, dept_role: deptRole, permission, allowed, updated_by: me, updated_at: now });
      if (error) return setup(error) || (() => { throw error; })();
      await audit(admin, id, me, 'department.permission_changed', { role: DEPT_ROLE_LABELS[deptRole as DeptRole], right: DEPT_PERMISSION_LABELS[permission as keyof typeof DEPT_PERMISSION_LABELS].label, allowed });
      return [200, { ok: true }];
    }

    if (action === 'dept_permission_reset') {
      const deny = adminOnly();
      if (deny) return deny;
      const { error } = await admin.from('department_role_overrides').delete().eq('department_id', id);
      if (error) return setup(error) || (() => { throw error; })();
      await audit(admin, id, me, 'department.permissions_reset', {});
      return [200, { ok: true }];
    }

    if (action === 'role_create' || action === 'role_update') {
      const deny = adminOnly();
      if (deny) return deny;
      if (ctx.roles === null) return [503, { ok: false, setupNeeded: true, error: ROLES_SETUP_MSG }];
      const label = body.label === undefined && action === 'role_update' ? undefined : cleanLabel(body.label);
      if (label === null) return [400, { ok: false, error: 'Give the role a name (2–40 characters).' }];
      const taken = (l: string, exceptId?: string) =>
        ctx.roles!.some((r) => r.id !== exceptId && r.label.toLowerCase() === l.toLowerCase()) ||
        Object.values(DEPT_ROLE_LABELS).some((b) => b.toLowerCase() === l.toLowerCase());
      const permissions = body.permissions === undefined ? undefined : cleanPermissions(body.permissions);

      if (action === 'role_create') {
        if (ctx.roles.length >= MAX_CUSTOM_ROLES) return [400, { ok: false, error: `A department can have up to ${MAX_CUSTOM_ROLES} custom roles.` }];
        if (taken(label!)) return [400, { ok: false, error: 'There is already a role with that name.' }];
        const { data, error } = await admin
          .from('department_custom_roles')
          .insert({ department_id: id, label, permissions: permissions || [], sort: ctx.roles.length, created_by: me })
          .select('id')
          .single();
        if (error) return setup(error) || (() => { throw error; })();
        await audit(admin, id, me, 'department.role_created', { role: label, rights: permissions || [] });
        return [200, { ok: true, id: data.id }];
      }

      const roleId = String(body.roleId || '');
      const current = ctx.roles.find((r) => r.id === roleId);
      if (!UUID.test(roleId) || !current) return [404, { ok: false, error: 'That role no longer exists.' }];
      if (label && taken(label, roleId)) return [400, { ok: false, error: 'There is already a role with that name.' }];
      const patch: Record<string, unknown> = { updated_at: now };
      if (label) patch.label = label;
      if (permissions) patch.permissions = permissions;
      const { error } = await admin.from('department_custom_roles').update(patch).eq('id', roleId).eq('department_id', id);
      if (error) return setup(error) || (() => { throw error; })();
      await audit(admin, id, me, 'department.role_updated', { role: label || current.label, ...(label && label !== current.label ? { renamedFrom: current.label } : {}), ...(permissions ? { rights: permissions } : {}) });
      return [200, { ok: true }];
    }

    if (action === 'role_delete') {
      const deny = adminOnly();
      if (deny) return deny;
      const roleId = String(body.roleId || '');
      const current = (ctx.roles || []).find((r) => r.id === roleId);
      if (!UUID.test(roleId) || !current) return [404, { ok: false, error: 'That role no longer exists.' }];
      // Members holding it simply go back to their normal role (foreign key: on delete set null).
      const { error } = await admin.from('department_custom_roles').delete().eq('id', roleId).eq('department_id', id);
      if (error) return setup(error) || (() => { throw error; })();
      await audit(admin, id, me, 'department.role_deleted', { role: current.label, heldBy: ctx.members.filter((m) => m.custom_role_id === roleId).length });
      return [200, { ok: true }];
    }

    if (action === 'member_custom_role') {
      // Admins, and the department's own Head, hand out custom roles.
      if (!church.isStructureAdmin && !church.isFullRights && myRole !== 'HEAD') return [403, { ok: false, error: 'Only the Head or an admin gives custom roles.' }];
      if (ctx.roles === null) return [503, { ok: false, setupNeeded: true, error: ROLES_SETUP_MSG }];
      const userId = String(body.userId || '');
      const target = ctx.members.find((m) => m.user_id === userId);
      if (!UUID.test(userId) || !target) return [404, { ok: false, error: 'That person is not in this department.' }];
      const roleId = body.customRoleId == null || body.customRoleId === '' ? null : String(body.customRoleId);
      const role = roleId ? ctx.roles.find((r) => r.id === roleId) : null;
      if (roleId && !role) return [404, { ok: false, error: 'That role no longer exists.' }];
      // Dec 4 2026: the Head appoints the Treasurer, so they may also give roles with money rights.
      // Money still moves only through Finance and Pastor approval.
      const { error } = await admin
        .from('department_members')
        .update({ custom_role_id: roleId, updated_at: now })
        .eq('department_id', id)
        .eq('user_id', userId);
      if (error) return setup(error) || (() => { throw error; })();
      const previous = target.custom_role_id ? ctx.roles.find((r) => r.id === target.custom_role_id)?.label || null : null;
      await audit(admin, id, me, 'member.custom_role', { userId, role: role?.label || null, previous });
      return [200, { ok: true }];
    }
  } catch (e) {
    const s = setup(e);
    if (s) return s;
    throw e;
  }
  return null;
}
