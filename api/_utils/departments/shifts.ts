/**
 * Department team rota (Dec 2026): Canaan → Departments → Schedule.
 *
 * Leaders (anyone who can manage members and plan activities) create duty shifts directly,
 * with no pastor approval needed, since these are the team's own duties, not church events.
 * They can repeat a shift at weekly intervals and assign people. Members see the whole rota, sign up
 * for open places, and confirm or decline what they were given.
 *
 * Tables: supabase/migrations/plcc_department_shifts.sql
 */
import { audit, isMissingTable, namesFor, notifyMany, UUID } from './common.js';
import { randomUUID } from 'node:crypto';
import { kampalaToIso } from './workflow.js';

export type ShiftPerson = { userId: string; name: string; status: 'ASSIGNED' | 'CONFIRMED' | 'DECLINED'; signedUp: boolean; note: string };
export type Shift = {
  id: string;
  seriesId: string | null;
  title: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  notes: string;
  slots: number;
  activityId: string | null;
  createdByName: string;
  people: ShiftPerson[];
};

const DAY = 86_400_000;
const MAX_EXTRA_SHIFTS = 12;

/** Past 14 days to 120 days ahead. null = the tables are not set up yet. */
export async function loadShifts(admin: any, departmentId: string): Promise<Shift[] | null> {
  const from = new Date(Date.now() - 14 * DAY).toISOString();
  const to = new Date(Date.now() + 120 * DAY).toISOString();
  const { data: shifts, error } = await admin
    .from('department_shifts')
    .select('id, series_id, title, starts_at, ends_at, location, notes, slots, activity_id, created_by')
    .eq('department_id', departmentId)
    .gte('starts_at', from)
    .lte('starts_at', to)
    .order('starts_at')
    .limit(400);
  if (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
  const ids = (shifts || []).map((s: any) => s.id);
  let people: any[] = [];
  if (ids.length) {
    const { data, error: e2 } = await admin
      .from('department_shift_people')
      .select('shift_id, user_id, status, signed_up, note')
      .in('shift_id', ids);
    if (e2) {
      if (isMissingTable(e2)) return null;
      throw e2;
    }
    people = data || [];
  }
  const names = await namesFor(admin, [...people.map((p) => p.user_id), ...(shifts || []).map((s: any) => s.created_by)]);
  return (shifts || []).map((s: any) => ({
    id: s.id,
    seriesId: s.series_id,
    title: s.title,
    startsAt: s.starts_at,
    endsAt: s.ends_at,
    location: s.location || '',
    notes: s.notes || '',
    slots: s.slots,
    activityId: s.activity_id,
    createdByName: names.get(s.created_by)?.name || 'A leader',
    people: people
      .filter((p) => p.shift_id === s.id)
      .map((p) => ({ userId: p.user_id, name: names.get(p.user_id)?.name || 'Team member', status: p.status, signedUp: p.signed_up === true, note: p.note || '' }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

const SHIFT_ACTIONS = ['shift_save', 'shift_delete', 'shift_assign', 'shift_unassign', 'shift_signup', 'shift_respond'];

export async function handleShiftAction(action: string, opts: {
  admin: any;
  departmentId: string;
  departmentName: string;
  me: string;
  member: boolean;
  manage: boolean;
  active: boolean;
  memberIds: string[];
  body: Record<string, unknown>;
}): Promise<[number, Record<string, unknown>] | null> {
  if (!SHIFT_ACTIONS.includes(action)) return null;
  const { admin, departmentId, departmentName, me, member, manage, active, memberIds, body } = opts;
  const denied: [number, Record<string, unknown>] = [403, { ok: false, error: 'You cannot change this part of the schedule.' }];
  const missing: [number, Record<string, unknown>] = [404, { ok: false, error: 'That shift was not found.' }];
  const notReady: [number, Record<string, unknown>] = [503, { ok: false, error: 'The team schedule has not been set up yet. Ask an administrator to run plcc_department_shifts.sql.' }];
  if (!active) return denied;
  const link = `/departments/${departmentId}?tab=schedule`;
  const shifts = () => admin.from('department_shifts');
  const people = () => admin.from('department_shift_people');

  const fail = (error: any): [number, Record<string, unknown>] => {
    if (isMissingTable(error)) return notReady;
    if (error?.code === '23503') return [409, { ok: false, error: 'That person is no longer on this team.' }];
    throw error;
  };

  // ---- create / edit ----------------------------------------------------------------
  if (action === 'shift_save') {
    if (!manage) return denied;
    const title = String(body.title || '').trim();
    const location = String(body.location || '').trim();
    const notes = String(body.notes || '').trim();
    const slots = Math.round(Number(body.slots) || 0);
    const startsAt = kampalaToIso(String(body.date || ''), String(body.start || ''));
    const endsAt = body.end ? kampalaToIso(String(body.date || ''), String(body.end || '')) : null;
    if (!title || title.length > 120) return [400, { ok: false, error: 'Give the shift a name (up to 120 characters).' }];
    if (!startsAt) return [400, { ok: false, error: 'Choose a date and start time.' }];
    if (endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) return [400, { ok: false, error: 'The end time must be after the start time.' }];
    if (slots < 1 || slots > 50) return [400, { ok: false, error: 'People needed must be between 1 and 50.' }];
    if (location.length > 120 || notes.length > 2000) return [400, { ok: false, error: 'Place is up to 120 characters and notes up to 2,000.' }];
    const activityId = UUID.test(String(body.activityId || '')) ? String(body.activityId) : null;
    const values = { title, location, notes, slots, activity_id: activityId, starts_at: startsAt, ends_at: endsAt };

    const shiftId = String(body.shiftId || '');
    if (shiftId) {
      if (!UUID.test(shiftId)) return missing;
      const { data, error } = await shifts().update(values).eq('id', shiftId).eq('department_id', departmentId).select('id').maybeSingle();
      if (error) return fail(error);
      if (!data) return missing;
      const { data: who } = await people().select('user_id').eq('shift_id', shiftId);
      await notifyMany(admin, (who || []).map((w: any) => w.user_id), me, { title: `${departmentName}: “${title}” was updated`, link, sourceId: shiftId });
      await audit(admin, departmentId, me, 'shift_update', { shiftId, title });
      return [200, { ok: true }];
    }

    if (Date.parse(startsAt) < Date.now() - DAY) return [400, { ok: false, error: 'Choose today or a later date.' }];
    const extraShifts = Math.min(MAX_EXTRA_SHIFTS, Math.max(0, Math.round(Number(body.repeatWeeks) || 0)));
    const interval = Number(body.intervalWeeks ?? 1);
    if (!Number.isInteger(interval) || interval < 1 || interval > 12) {
      return [400, { ok: false, error: 'Choose an interval of 1 to 12 weeks.' }];
    }
    const step = interval * 7 * DAY;
    const seriesId = extraShifts > 0 ? randomUUID() : null;
    const rows = Array.from({ length: extraShifts + 1 }, (_, i) => ({
      ...values,
      department_id: departmentId,
      series_id: seriesId,
      created_by: me,
      starts_at: new Date(Date.parse(startsAt) + i * step).toISOString(),
      ends_at: endsAt ? new Date(Date.parse(endsAt) + i * step).toISOString() : null,
    }));
    const { error } = await shifts().insert(rows);
    if (error) return fail(error);
    await audit(admin, departmentId, me, 'shift_create', { title, count: rows.length });
    return [200, { ok: true, created: rows.length }];
  }

  // Everything below works on one existing shift.
  const shiftId = String(body.shiftId || '');
  if (!UUID.test(shiftId)) return missing;
  const { data: shift, error: shiftErr } = await shifts()
    .select('id, title, starts_at, slots, series_id')
    .eq('id', shiftId)
    .eq('department_id', departmentId)
    .maybeSingle();
  if (shiftErr) return fail(shiftErr);
  if (!shift) return missing;
  const upcoming = Date.parse(shift.starts_at) > Date.now();

  if (action === 'shift_delete') {
    if (!manage) return denied;
    const series = body.scope === 'series' && shift.series_id;
    const { data: gone, error } = series
      ? await shifts().delete().eq('department_id', departmentId).eq('series_id', shift.series_id).gte('starts_at', shift.starts_at).select('id')
      : await shifts().delete().eq('department_id', departmentId).eq('id', shiftId).select('id');
    if (error) return fail(error);
    await audit(admin, departmentId, me, 'shift_delete', { shiftId, title: shift.title, count: (gone || []).length });
    return [200, { ok: true, removed: (gone || []).length }];
  }

  const { data: current, error: curErr } = await people().select('user_id, status').eq('shift_id', shiftId);
  if (curErr) return fail(curErr);
  const filled = (current || []).filter((p: any) => p.status !== 'DECLINED').length;

  if (action === 'shift_assign') {
    if (!manage) return denied;
    if (!upcoming) return [409, { ok: false, error: 'This shift has already started.' }];
    const userId = String(body.userId || '');
    if (!UUID.test(userId) || !memberIds.includes(userId)) return [400, { ok: false, error: 'Choose someone on this team.' }];
    const existing = (current || []).find((p: any) => p.user_id === userId);
    const { error } = existing
      ? await people().update({ status: 'ASSIGNED', note: '', updated_at: new Date().toISOString() }).eq('shift_id', shiftId).eq('user_id', userId)
      : await people().insert({ shift_id: shiftId, department_id: departmentId, user_id: userId, status: 'ASSIGNED', signed_up: false });
    if (error) return fail(error);
    await notifyMany(admin, [userId], me, { title: `${departmentName}: you’re on “${shift.title}”`, body: 'Open the team schedule to confirm.', link, sourceId: shiftId });
    await audit(admin, departmentId, me, 'shift_assign', { shiftId, userId });
    return [200, { ok: true }];
  }

  if (action === 'shift_unassign') {
    const userId = String(body.userId || me);
    if (userId !== me && !manage) return denied;
    if (userId === me && !manage && !upcoming) return [409, { ok: false, error: 'This shift has already started.' }];
    const { error } = await people().delete().eq('shift_id', shiftId).eq('user_id', userId);
    if (error) return fail(error);
    await audit(admin, departmentId, me, 'shift_unassign', { shiftId, userId });
    return [200, { ok: true }];
  }

  if (action === 'shift_signup') {
    if (!member) return [403, { ok: false, error: 'Join this department to sign up for shifts.' }];
    if (!upcoming) return [409, { ok: false, error: 'This shift has already started.' }];
    if ((current || []).some((p: any) => p.user_id === me && p.status !== 'DECLINED')) return [409, { ok: false, error: 'You’re already on this shift.' }];
    if (filled >= shift.slots) return [409, { ok: false, error: 'This shift is full.' }];
    const existing = (current || []).some((p: any) => p.user_id === me);
    const { error } = existing
      ? await people().update({ status: 'CONFIRMED', signed_up: true, note: '', updated_at: new Date().toISOString() }).eq('shift_id', shiftId).eq('user_id', me)
      : await people().insert({ shift_id: shiftId, department_id: departmentId, user_id: me, status: 'CONFIRMED', signed_up: true });
    if (error) return fail(error);
    await audit(admin, departmentId, me, 'shift_signup', { shiftId });
    return [200, { ok: true }];
  }

  if (action === 'shift_respond') {
    const response = String(body.response || '');
    if (response !== 'CONFIRMED' && response !== 'DECLINED') return [400, { ok: false, error: 'Choose Confirm or Can’t make it.' }];
    if (!upcoming) return [409, { ok: false, error: 'This shift has already started.' }];
    if (!(current || []).some((p: any) => p.user_id === me)) return missing;
    const note = String(body.note || '').trim().slice(0, 200);
    const { error } = await people().update({ status: response, note, updated_at: new Date().toISOString() }).eq('shift_id', shiftId).eq('user_id', me);
    if (error) return fail(error);
    await audit(admin, departmentId, me, 'shift_respond', { shiftId, response });
    return [200, { ok: true }];
  }
  return null;
}
