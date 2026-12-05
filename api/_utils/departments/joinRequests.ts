import { isBlockedRole } from './access.js';
import { audit, deptMemberIds, isMissingTable, namesFor, notifyMany, UUID } from './common.js';

export async function loadJoinRequests(admin: any, departmentId: string, me: string, manage: boolean, memberIds: string[]) {
  let query = admin.from('department_join_requests').select('user_id').eq('department_id', departmentId);
  if (!manage) query = query.eq('user_id', me);
  const { data, error } = await query.order('requested_at');
  if (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
  const pending: string[] = (data || []).map((row: { user_id: string }) => row.user_id).filter((id: string) => !memberIds.includes(id));
  const names = manage ? await namesFor(admin, pending) : null;
  return {
    requested: pending.includes(me),
    requests: manage ? pending.map((userId) => ({ userId, name: names?.get(userId)?.name || 'Member' })) : [],
  };
}

export async function handleJoinAction(action: string, opts: {
  admin: any;
  departmentId: string;
  departmentName: string;
  me: string;
  member: boolean;
  manage: boolean;
  active: boolean;
  body: Record<string, unknown>;
}): Promise<[number, Record<string, unknown>] | null> {
  if (action !== 'join_request' && action !== 'join_decide') return null;
  const { admin, departmentId, departmentName, me, member, manage, active, body } = opts;
  if (!active || (action === 'join_request' ? member : !manage)) {
    return [403, { ok: false, error: 'You cannot make this change.' }];
  }
  const link = `/departments/${departmentId}`;
  if (action === 'join_request') {
    const { error } = await admin.from('department_join_requests').insert({ department_id: departmentId, user_id: me });
    if (isMissingTable(error)) return [503, { ok: false, error: 'Join requests are awaiting setup.' }];
    if (error?.code === '23505') return [200, { ok: true }];
    if (error) throw error;
    await audit(admin, departmentId, me, 'join.requested', {});
    await notifyMany(admin, await deptMemberIds(admin, departmentId, ['HEAD']), me, {
      title: `New request to join ${departmentName}`,
      link: `${link}?tab=members`,
    });
  } else {
    const userId = String(body.userId || '');
    if (!UUID.test(userId) || typeof body.approve !== 'boolean') {
      return [400, { ok: false, error: 'Choose a request and a decision.' }];
    }
    if (body.approve) {
      const { data: user, error } = await admin.from('users').select('role').eq('id', userId).maybeSingle();
      if (error) throw error;
      if (!user || isBlockedRole(user.role)) return [409, { ok: false, error: 'This account cannot join a department yet.' }];
    }
    const { data: decided, error } = await admin.rpc('decide_department_join', {
      p_department: departmentId, p_user: userId, p_actor: me, p_approve: body.approve,
    });
    if (error) throw error;
    if (!decided) return [404, { ok: false, error: 'This request has already been handled.' }];
    await audit(admin, departmentId, me, body.approve ? 'join.approved' : 'join.declined', { userId });
    await notifyMany(admin, [userId], me, { title: `${departmentName} join request ${body.approve ? 'approved' : 'declined'}`, link });
  }
  return [200, { ok: true }];
}
