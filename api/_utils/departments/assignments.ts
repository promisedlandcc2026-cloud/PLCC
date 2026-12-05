import { audit, isMissingTable, notifyMany, UUID } from './common.js';
import { kampalaToIso } from './workflow.js';

export async function loadAssignments(admin: any, departmentId: string, me: string, manage: boolean) {
  let query = admin.from('department_assignments')
    .select('id, user_id, activity_id, duty, reporting_at, instructions, response, department_activities!inner(status)')
    .eq('department_id', departmentId)
    .eq('department_activities.status', 'APPROVED')
    .order('reporting_at');
  if (!manage) query = query.eq('user_id', me);
  const { data, error } = await query;
  if (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
  return (data || []).map((row: any) => ({
    id: row.id,
    userId: row.user_id,
    activityId: row.activity_id,
    duty: row.duty,
    reportingAt: row.reporting_at,
    instructions: row.instructions,
    response: row.response,
  }));
}

export async function handleAssignmentAction(action: string, opts: {
  admin: any;
  departmentId: string;
  me: string;
  member: boolean;
  manage: boolean;
  active: boolean;
  memberIds: string[];
  body: Record<string, unknown>;
}): Promise<[number, Record<string, unknown>] | null> {
  if (!['assignment_save', 'assignment_respond', 'assignment_remove'].includes(action)) return null;
  const { admin, departmentId, me, member, manage, active, memberIds, body } = opts;
  const denied: [number, Record<string, unknown>] = [403, { ok: false, error: 'You cannot change this assignment.' }];
  const missing: [number, Record<string, unknown>] = [404, { ok: false, error: 'Assignment not found.' }];
  const respond = action === 'assignment_respond';
  if (!active || !(respond ? member : manage)) return denied;

  const activityId = String(body.activityId || '');
  if (!UUID.test(activityId)) return [400, { ok: false, error: 'Choose an activity.' }];
  const { data: activity, error: activityError } = await admin.from('department_activities')
    .select('id, title, status, starts_at').eq('department_id', departmentId).eq('id', activityId).maybeSingle();
  if (activityError) throw activityError;
  if (!activity) return missing;
  if (action !== 'assignment_remove' && (activity.status !== 'APPROVED' || Date.parse(activity.starts_at) <= Date.now())) {
    return [409, { ok: false, error: 'This activity must be approved and upcoming.' }];
  }

  const table = () => admin.from('department_assignments');
  const userId = respond ? me : String(body.userId || '');
  if (!UUID.test(userId) || !memberIds.includes(userId)) return missing;

  const assignmentId = String(body.assignmentId || '');
  let result;
  if (respond || action === 'assignment_remove') {
    if (!UUID.test(assignmentId)) return missing;
    if (respond && body.response !== 'CONFIRMED' && body.response !== 'DECLINED') {
      return [400, { ok: false, error: 'Choose Confirm or Decline.' }];
    }
    result = await (respond ? table().update({ response: body.response }) : table().delete())
      .eq('department_id', departmentId).eq('activity_id', activityId).eq('user_id', userId)
      .eq('id', assignmentId).select('id').maybeSingle();
  } else {
    const duty = typeof body.duty === 'string' ? body.duty.trim() : '';
    const instructions = typeof body.instructions === 'string' ? body.instructions.trim() : '';
    const reportingAt = kampalaToIso(String(body.date || ''), String(body.time || ''));
    if (!duty || duty.length > 120 || instructions.length > 2000 || !reportingAt || Date.parse(reportingAt) > Date.parse(activity.starts_at)) {
      return [400, { ok: false, error: 'Enter a duty and a reporting time at or before the start. Instructions can be up to 2,000 characters.' }];
    }
    const values = { duty, reporting_at: reportingAt, instructions, response: 'PENDING' };
    if (assignmentId) {
      if (!UUID.test(assignmentId)) return missing;
      result = await table().update(values).eq('department_id', departmentId)
        .eq('activity_id', activityId).eq('user_id', userId).eq('id', assignmentId).select('id').maybeSingle();
    } else {
      result = await table().insert({ ...values, department_id: departmentId, activity_id: activityId, user_id: userId }).select('id').single();
    }
  }

  if (result.error) {
    if (result.error.code === '23505') return [409, { ok: false, error: 'This person already has an assignment for the activity.' }];
    if (result.error.code === '23503') return [409, { ok: false, error: 'The activity or team membership has changed.' }];
    if (isMissingTable(result.error)) return [503, { ok: false, error: 'Team scheduling has not been set up yet.' }];
    throw result.error;
  }
  if (!result.data) return missing;

  await audit(admin, departmentId, me, action, { activityId, userId, assignmentId: result.data.id, ...(respond ? { response: body.response } : {}) });
  if (action === 'assignment_save') {
    await notifyMany(admin, [userId], me, {
      title: `Team assignment: ${activity.title}`,
      link: `/departments/${departmentId}?tab=schedule`,
      sourceId: result.data.id,
    });
  }
  return [200, { ok: true }];
}
