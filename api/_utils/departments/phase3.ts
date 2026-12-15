/**
 * PLCC Core Departments — Phase 3 server (Nov 25 2026): attendance, reports, performance, requisitions.
 * Called from handler.ts. Tables: supabase/migrations/plcc_departments_phase3.sql.
 */
import type { ChurchAccess, DeptPermission, DeptRole } from './access.js';
import { UUID, audit, deptMemberIds, isMissingTable, namesFor, notifyMany, oversightIds } from './common.js';
import {
  attendanceRate,
  canActOnReq,
  canCancelReq,
  canMarkPaid,
  computePerformance,
  initialReqStatus,
  nextReqStatus,
  parseMarks,
  parseReport,
  parseRequisition,
  periodLabel,
  type ReqRow,
  type ReqStatus,
} from './workflow3.js';

export const PHASE3_MSG = 'Attendance, reports and requisitions are not set up yet. Run supabase/migrations/plcc_departments_phase3.sql in Supabase first.';
const REQ_COLS = 'id, department_id, activity_id, title, purpose, amount_ugx, needed_by, status, created_by, head_by, head_at, finance_by, finance_at, finance_note, pastor_by, pastor_at, rejected_by, rejected_at, rejected_stage, reject_note, paid_by, paid_at, paid_reference, created_at, updated_at';
// Dec 4 2026: receipts on requisitions (columns + private bucket from plcc_departments_roles_receipts.sql).
const RECEIPT_COLS = 'receipt_path, receipt_name, receipt_uploaded_by, receipt_uploaded_at';
export const RECEIPT_BUCKET = 'department-receipts';
const RECEIPT_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const RECEIPT_MAX_BYTES = 3 * 1024 * 1024;
// Dec 13 2026: several receipts / quotes per requisition, from the moment it is raised.
export const REQ_MAX_RECEIPTS = 5;
export const REQ_RECEIPTS_SETUP =
  'Several receipts per requisition need a one-time setup. Run supabase/migrations/plcc_requisition_receipts.sql in Supabase first.';

/** Requisitions with their receipts, falling back while the Dec 4 / Dec 13 SQL is not run yet. */
async function selectReqs(build: (cols: string) => any): Promise<any[]> {
  const withAll = await build(`${REQ_COLS}, ${RECEIPT_COLS}, receipts`);
  if (!withAll.error) return withAll.data || [];
  const withReceipt = await build(`${REQ_COLS}, ${RECEIPT_COLS}`);
  if (!withReceipt.error) return withReceipt.data || [];
  const { data, error } = await build(REQ_COLS);
  if (error) throw error;
  return data || [];
}

/** Everyone who uploaded a receipt on these rows (for names). */
function receiptUploaders(r: any): string[] {
  return [r.receipt_uploaded_by, ...(Array.isArray(r.receipts) ? r.receipts.map((x: any) => x?.uploadedBy) : [])].filter(Boolean);
}

/** Short-lived private links to receipts (1 hour); store paths are swapped for opaque ids. */
async function attachReceiptUrls(admin: any, shaped: any[]): Promise<void> {
  const all = shaped.flatMap((r) => r.receipts || []).filter((x: any) => x.path);
  if (all.length) {
    try {
      const { data } = await admin.storage.from(RECEIPT_BUCKET).createSignedUrls(all.map((x: any) => x.path), 60 * 60);
      const byPath = new Map<string, string>((data || []).map((d: any) => [d.path, d.signedUrl]));
      for (const x of all) x.url = byPath.get(x.path) || null;
    } catch {
      /* receipts still listed; links appear next load */
    }
  }
  for (const r of shaped) {
    for (const x of r.receipts || []) {
      if (!x.path) continue;
      x.id = Buffer.from(x.path).toString('base64url');
      delete x.path;
    }
    r.receipt = r.receipts?.[0] || null;
  }
}
const REPORT_COLS = 'id, department_id, period_type, period_start, title, summary, achievements, challenges, plans, support_needed, status, submitted_by, submitted_at, reviewed_by, reviewed_at, review_note';
const OPEN_REQ: ReqStatus[] = ['PENDING_HEAD', 'PENDING_FINANCE', 'PENDING_PASTOR', 'APPROVED'];
const DAY = 864e5;

type Perms = Record<DeptPermission, boolean>;

/** Finance officers: users.role FINANCE, plus the Head and Treasurer of the Finance department. */
export async function isFinanceOfficer(admin: any, userId: string, role: string | null | undefined): Promise<boolean> {
  if (String(role || '').toUpperCase() === 'FINANCE') return true;
  return (await financeOfficerIds(admin)).includes(userId);
}

export async function financeOfficerIds(admin: any): Promise<string[]> {
  const ids = new Set<string>();
  const { data: fin } = await admin.from('users').select('id').eq('role', 'FINANCE');
  for (const u of fin || []) ids.add(u.id);
  const { data: dept } = await admin.from('departments').select('id').eq('slug', 'finance').maybeSingle();
  if (dept?.id) {
    const { data: leaders } = await admin.from('department_members').select('user_id, dept_role').eq('department_id', dept.id);
    for (const l of leaders || []) if (l.dept_role === 'HEAD' || l.dept_role === 'TREASURER') ids.add(l.user_id);
  }
  return [...ids];
}

export function shapeReq(r: any, names: Map<string, { name: string }>, dept?: { id: string; name: string; color: string; icon: string }) {
  const n = (id: string | null) => (id ? names.get(id)?.name || 'Someone' : null);
  return {
    id: r.id,
    departmentId: r.department_id,
    activityId: r.activity_id || null,
    title: r.title,
    purpose: r.purpose || '',
    amountUgx: Number(r.amount_ugx),
    neededBy: r.needed_by || null,
    status: r.status as ReqStatus,
    createdBy: r.created_by,
    createdByName: n(r.created_by),
    headByName: n(r.head_by),
    headAt: r.head_at,
    financeByName: n(r.finance_by),
    financeAt: r.finance_at,
    financeNote: r.finance_note || null,
    pastorByName: n(r.pastor_by),
    pastorAt: r.pastor_at,
    rejectedByName: n(r.rejected_by),
    rejectedStage: r.rejected_stage || null,
    rejectNote: r.reject_note || null,
    paidByName: n(r.paid_by),
    paidAt: r.paid_at,
    paidReference: r.paid_reference || null,
    receipts: [
      ...(r.receipt_path
        ? [{ path: r.receipt_path as string, name: (r.receipt_name as string) || 'Receipt', mime: '', uploadedByName: n(r.receipt_uploaded_by), uploadedAt: r.receipt_uploaded_at as string, url: null as string | null }]
        : []),
      ...(Array.isArray(r.receipts) ? r.receipts : [])
        .filter((x: any) => x && typeof x.path === 'string')
        .map((x: any) => ({ path: x.path as string, name: String(x.name || 'Receipt'), mime: String(x.mime || ''), uploadedByName: n(x.uploadedBy || null), uploadedAt: x.uploadedAt || null, url: null as string | null })),
    ] as { id?: string; path?: string; name: string; mime: string; uploadedByName: string | null; uploadedAt: string | null; url: string | null }[],
    receipt: null as unknown,
    createdAt: r.created_at,
    headBy: r.head_by,
    financeBy: r.finance_by,
    ...(dept ? { department: dept } : {}),
  };
}

function shapeReport(r: any, names: Map<string, { name: string }>, dept?: any) {
  return {
    id: r.id,
    departmentId: r.department_id,
    periodType: r.period_type,
    periodStart: r.period_start,
    periodLabel: periodLabel(r.period_type, r.period_start),
    title: r.title,
    summary: r.summary || '',
    achievements: r.achievements || '',
    challenges: r.challenges || '',
    plans: r.plans || '',
    supportNeeded: r.support_needed || '',
    status: r.status,
    submittedBy: r.submitted_by,
    submittedByName: names.get(r.submitted_by)?.name || 'Someone',
    submittedAt: r.submitted_at,
    reviewedByName: r.reviewed_by ? names.get(r.reviewed_by)?.name || 'A Pastor' : null,
    reviewedAt: r.reviewed_at,
    reviewNote: r.review_note || null,
    // Dec 4 2026: receipts & attachments (links added by attachReportUrls; paths never sent).
    attachments: (Array.isArray(r.attachments) ? r.attachments : []).map((a: any) => ({
      path: String(a.path || ''),
      name: String(a.name || 'Attachment'),
      mime: String(a.mime || ''),
      uploadedByName: names.get(a.uploadedBy)?.name || 'Someone',
      uploadedAt: a.uploadedAt || null,
      url: null as string | null,
    })),
    ...(dept ? { department: dept } : {}),
  };
}

const REPORT_MAX_FILES = 5;

/** Reports with their attachments, or without them until the Dec 4 SQL is run. */
async function selectReports(build: (cols: string) => any): Promise<any[]> {
  const withFiles = await build(`${REPORT_COLS}, attachments`);
  if (!withFiles.error) return withFiles.data || [];
  const { data, error } = await build(REPORT_COLS);
  if (error) throw error;
  return data || [];
}

/** Short-lived private links (1 hour) for report attachments; the store path is not sent. */
async function attachReportUrls(admin: any, shaped: any[]): Promise<void> {
  const all = shaped.flatMap((r) => r.attachments || []).filter((a: any) => a.path);
  if (all.length) {
    try {
      const { data } = await admin.storage.from(RECEIPT_BUCKET).createSignedUrls(all.map((a: any) => a.path), 60 * 60);
      const byPath = new Map<string, string>((data || []).map((d: any) => [d.path, d.signedUrl]));
      for (const a of all) a.url = byPath.get(a.path) || null;
    } catch {
      /* listed without a link; it appears next load */
    }
  }
  // Keep an opaque id so a file can be removed, but not the storage path itself.
  for (const r of shaped) for (const a of r.attachments || []) { a.id = Buffer.from(a.path).toString('base64url'); delete a.path; }
}

/** Performance for one department (last 90 days). */
export async function departmentPerformance(admin: any, departmentId: string, today = new Date()) {
  const since = new Date(today.getTime() - 90 * DAY).toISOString().slice(0, 10);
  const { data: sessions, error } = await admin.from('department_attendance_sessions').select('id').eq('department_id', departmentId).gte('held_on', since);
  if (error) throw error;
  const sessionIds = (sessions || []).map((s: any) => s.id);
  const { data: marks } = sessionIds.length ? await admin.from('department_attendance').select('status').in('session_id', sessionIds) : { data: [] };
  const { data: acts } = await admin
    .from('department_activities')
    .select('status, starts_at')
    .eq('department_id', departmentId)
    .in('status', ['APPROVED', 'COMPLETED'])
    .gte('starts_at', new Date(today.getTime() - 90 * DAY).toISOString())
    .lte('starts_at', today.toISOString());
  const { data: reports } = await admin.from('department_reports').select('period_start').eq('department_id', departmentId).eq('period_type', 'MONTHLY');
  const { count: openReqs } = await admin.from('department_requisitions').select('id', { count: 'exact', head: true }).eq('department_id', departmentId).in('status', OPEN_REQ);
  return computePerformance({
    marks: marks || [],
    sessions: sessionIds.length,
    pastApprovedOrDone: acts || [],
    monthlyReportPeriods: (reports || []).map((r: any) => r.period_start),
    today,
    openRequisitions: openReqs || 0,
  });
}

/** Extra dashboard data for one department. Never throws when Phase 3 is not installed. */
export async function loadPhase3(admin: any, opts: { departmentId: string; me: string; perms: Perms; church: ChurchAccess; myRole: DeptRole | null; financeOfficer: boolean }) {
  const { departmentId: id, me, perms, church, myRole } = opts;
  try {
    const out: any = { phase3Ready: true, attendance: null, myAttendance: null, reports: null, requisitions: null, performance: null };
    const seeAllAttendance = perms['attendance.record'] || perms['members.view'] || church.isOversight;

    const { data: sessions, error } = await admin.from('department_attendance_sessions').select('id, activity_id, title, held_on, recorded_by').eq('department_id', id).order('held_on', { ascending: false }).limit(60);
    if (error) throw error;
    const sIds = (sessions || []).map((s: any) => s.id);
    const { data: marks } = sIds.length ? await admin.from('department_attendance').select('session_id, user_id, status').in('session_id', sIds) : { data: [] };
    const all = marks || [];
    if (seeAllAttendance) {
      const names = await namesFor(admin, (sessions || []).map((s: any) => s.recorded_by));
      out.attendance = (sessions || []).map((s: any) => {
        const m = all.filter((x: any) => x.session_id === s.id);
        return {
          id: s.id,
          activityId: s.activity_id || null,
          title: s.title,
          heldOn: s.held_on,
          recordedByName: names.get(s.recorded_by)?.name || 'Someone',
          present: m.filter((x: any) => x.status === 'PRESENT').length,
          absent: m.filter((x: any) => x.status === 'ABSENT').length,
          excused: m.filter((x: any) => x.status === 'EXCUSED').length,
          marks: perms['attendance.record'] || church.isOversight ? m.map((x: any) => ({ userId: x.user_id, status: x.status })) : undefined,
        };
      });
    }
    if (myRole) {
      const mine = all.filter((x: any) => x.user_id === me);
      out.myAttendance = {
        rate: attendanceRate(mine),
        sessions: (sessions || [])
          .filter((s: any) => mine.some((x: any) => x.session_id === s.id))
          .slice(0, 12)
          .map((s: any) => ({ id: s.id, title: s.title, heldOn: s.held_on, status: mine.find((x: any) => x.session_id === s.id)?.status })),
      };
    }

    if (perms['reports.submit'] || perms['members.manage'] || church.isOversight) {
      const reps = await selectReports((cols) => admin.from('department_reports').select(cols).eq('department_id', id).order('period_start', { ascending: false }).limit(40));
      const names = await namesFor(admin, reps.flatMap((r: any) => [r.submitted_by, r.reviewed_by, ...(Array.isArray(r.attachments) ? r.attachments.map((a: any) => a.uploadedBy) : [])]));
      const shapedReports = reps.map((r: any) => shapeReport(r, names));
      await attachReportUrls(admin, shapedReports);
      out.reports = shapedReports;
      out.performance = await departmentPerformance(admin, id);
    }

    if (perms['finance.view'] || opts.financeOfficer) {
      const reqs = await selectReqs((cols) => admin.from('department_requisitions').select(cols).eq('department_id', id).order('created_at', { ascending: false }).limit(60));
      const names = await namesFor(admin, reqs.flatMap((r: any) => [r.created_by, r.head_by, r.finance_by, r.pastor_by, r.rejected_by, r.paid_by, ...receiptUploaders(r)]));
      const shaped = reqs.map((r: any) => shapeReq(r, names));
      await attachReceiptUrls(admin, shaped);
      out.requisitions = shaped;
    }
    return out;
  } catch (e) {
    if (isMissingTable(e)) return { phase3Ready: false, attendance: null, myAttendance: null, reports: null, requisitions: null, performance: null };
    throw e;
  }
}

/** Everything waiting for this person: requisition stages, payments, reports to review. */
export async function loadQueues(admin: any, opts: { me: string; church: ChurchAccess; financeOfficer: boolean }) {
  const { me, church, financeOfficer } = opts;
  const [{ data: headRows }, { data: actingRows }] = await Promise.all([
    admin.from('department_members').select('department_id').eq('user_id', me).eq('dept_role', 'HEAD'),
    admin.from('department_members').select('department_id, departments!inner(is_active)')
      .eq('user_id', me).eq('dept_role', 'ASSISTANT_HEAD').eq('departments.is_active', true)
      .gt('acting_head_until', new Date().toISOString()),
  ]);
  const headDepts: string[] = [...(headRows || []), ...(actingRows || [])].map((r: any) => r.department_id);
  const statuses: ReqStatus[] = [];
  if (church.isOversight) statuses.push('PENDING_PASTOR');
  if (financeOfficer) statuses.push('PENDING_FINANCE', 'APPROVED');
  let reqRows: any[] = [];
  try {
    if (statuses.length) {
      reqRows = await selectReqs((cols) => admin.from('department_requisitions').select(cols).in('status', statuses).order('created_at').limit(200));
    }
    if (headDepts.length) {
      const data = await selectReqs((cols) => admin.from('department_requisitions').select(cols).eq('status', 'PENDING_HEAD').in('department_id', headDepts).order('created_at').limit(200));
      reqRows = reqRows.concat(data);
    }
    // Hide the ones this person may not act on (own requisition, or already acted at an earlier stage).
    reqRows = reqRows.filter((r) => r.created_by !== me && r.head_by !== me && (r.status === 'APPROVED' || r.finance_by !== me));
    let reportRows: any[] = [];
    if (church.isOversight) {
      const data = await selectReports((cols) => admin.from('department_reports').select(cols).eq('status', 'SUBMITTED').order('submitted_at').limit(200));
      reportRows = data.filter((r: any) => r.submitted_by !== me);
    }
    const deptIds = [...new Set([...reqRows, ...reportRows].map((r) => r.department_id))];
    const { data: depts } = deptIds.length ? await admin.from('departments').select('id, name, color, icon').in('id', deptIds) : { data: [] };
    const dmap = new Map((depts || []).map((d: any) => [d.id, { id: d.id, name: d.name, color: d.color, icon: d.icon }]));
    const names = await namesFor(admin, [...reqRows.flatMap((r) => [r.created_by, r.head_by, r.finance_by, r.pastor_by, ...receiptUploaders(r)]), ...reportRows.map((r) => r.submitted_by)]);
    const shapedReports = reportRows.map((r) => shapeReport(r, names, dmap.get(r.department_id)));
    await attachReportUrls(admin, shapedReports);
    const shapedReqs = reqRows.map((r) => shapeReq(r, names, dmap.get(r.department_id) as any));
    await attachReceiptUrls(admin, shapedReqs);
    return {
      phase3Ready: true,
      requisitions: shapedReqs,
      reports: shapedReports,
      isHead: headDepts.length > 0,
    };
  } catch (e) {
    if (isMissingTable(e)) return { phase3Ready: false, requisitions: [], reports: [], isHead: headDepts.length > 0 };
    throw e;
  }
}

/** Church-wide performance table for Pastors, the Apostle and admins. */
export async function loadPerformanceOverview(admin: any) {
  const { data: depts } = await admin.from('departments').select('id, name, color, icon, sort_order').eq('is_active', true).order('sort_order').order('name');
  const { data: members } = await admin.from('department_members').select('department_id, user_id, dept_role');
  const heads = (members || []).filter((m: any) => m.dept_role === 'HEAD');
  const names = await namesFor(admin, heads.map((h: any) => h.user_id));
  const rows = [];
  for (const d of depts || []) {
    const head = heads.find((h: any) => h.department_id === d.id);
    rows.push({
      id: d.id,
      name: d.name,
      color: d.color,
      icon: d.icon,
      headName: head ? names.get(head.user_id)?.name || 'Member' : null,
      memberCount: (members || []).filter((m: any) => m.department_id === d.id).length,
      performance: await departmentPerformance(admin, d.id),
    });
  }
  return rows;
}

type Ctx = {
  admin: any;
  me: string;
  id: string;
  dept: { id: string; name: string; is_active: boolean };
  perms: Perms;
  church: ChurchAccess;
  myRole: DeptRole | null;
  body: any;
  role: string | null;
};

/** Phase 3 actions. Returns [status, json] or null when the action is not a Phase 3 one. */
export async function handlePhase3Action(action: string, ctx: Ctx): Promise<[number, any] | null> {
  const { admin, me, id, dept, perms, church, myRole, body } = ctx;
  const link = (tab: string) => `/departments/${id}?tab=${tab}`;
  const now = new Date().toISOString();
  const missing = (e: any): [number, any] | null => (isMissingTable(e) ? [503, { ok: false, setupNeeded: true, error: PHASE3_MSG }] : null);

  // ---------------- Attendance ----------------
  if (action === 'attendance_save') {
    if (!perms['attendance.record']) return [403, { ok: false, error: 'You cannot record attendance in this department.' }];
    const memberIds = new Set(await deptMemberIds(admin, id));
    const parsed = parseMarks(body.marks, memberIds);
    if ('error' in parsed) return [400, { ok: false, error: parsed.error }];
    const heldOn = String(body.heldOn || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(heldOn)) return [400, { ok: false, error: 'Choose the date.' }];
    if (new Date(`${heldOn}T00:00:00+03:00`).getTime() > Date.now() + DAY) return [400, { ok: false, error: 'Attendance cannot be recorded for a future date.' }];
    let title = String(body.title || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const activityId = body.activityId && UUID.test(String(body.activityId)) ? String(body.activityId) : null;
    if (activityId) {
      const { data: act } = await admin.from('department_activities').select('id, title, status').eq('id', activityId).eq('department_id', id).maybeSingle();
      if (!act || !['APPROVED', 'COMPLETED'].includes(act.status)) return [400, { ok: false, error: 'Choose an approved activity.' }];
      if (!title) title = act.title;
    }
    if (title.length < 2) return [400, { ok: false, error: 'Name the meeting (e.g. Sunday rehearsal).' }];
    let sessionId = body.sessionId && UUID.test(String(body.sessionId)) ? String(body.sessionId) : null;
    if (sessionId) {
      const { data: s } = await admin.from('department_attendance_sessions').select('id').eq('id', sessionId).eq('department_id', id).maybeSingle();
      if (!s) return [404, { ok: false, error: 'Session not found.' }];
      const { error } = await admin.from('department_attendance_sessions').update({ title, held_on: heldOn, activity_id: activityId, updated_at: now }).eq('id', sessionId);
      if (error) return missing(error) || (() => { throw error; })();
      await admin.from('department_attendance').delete().eq('session_id', sessionId);
    } else {
      const { data: s, error } = await admin.from('department_attendance_sessions').insert({ department_id: id, activity_id: activityId, title, held_on: heldOn, recorded_by: me }).select('id').single();
      if (error) {
        if (String(error.code) === '23505') return [409, { ok: false, error: 'Attendance for this activity is already recorded. Open it to edit.' }];
        return missing(error) || (() => { throw error; })();
      }
      sessionId = s.id;
    }
    const { error: mErr } = await admin.from('department_attendance').insert(parsed.value.map((m) => ({ session_id: sessionId, user_id: m.userId, status: m.status })));
    if (mErr) throw mErr;
    const present = parsed.value.filter((m) => m.status === 'PRESENT').length;
    await audit(admin, id, me, body.sessionId ? 'attendance.updated' : 'attendance.recorded', { sessionId, title, heldOn, present, total: parsed.value.length });
    return [200, { ok: true, id: sessionId }];
  }

  if (action === 'attendance_delete') {
    if (!perms['attendance.record']) return [403, { ok: false, error: 'You cannot change attendance in this department.' }];
    const sessionId = String(body.sessionId || '');
    if (!UUID.test(sessionId)) return [400, { ok: false, error: 'Unknown session.' }];
    const { data: s } = await admin.from('department_attendance_sessions').select('id, title, held_on').eq('id', sessionId).eq('department_id', id).maybeSingle();
    if (!s) return [404, { ok: false, error: 'Session not found.' }];
    const { error } = await admin.from('department_attendance_sessions').delete().eq('id', sessionId);
    if (error) throw error;
    await audit(admin, id, me, 'attendance.deleted', { sessionId, title: s.title, heldOn: s.held_on });
    return [200, { ok: true }];
  }

  // ---------------- Reports ----------------
  if (action === 'report_submit') {
    if (!perms['reports.submit']) return [403, { ok: false, error: 'You cannot submit reports for this department.' }];
    const parsed = parseReport(body);
    if ('error' in parsed) return [400, { ok: false, error: parsed.error }];
    const v = parsed.value;
    const row = { title: v.title, summary: v.summary, achievements: v.achievements, challenges: v.challenges, plans: v.plans, support_needed: v.supportNeeded, status: 'SUBMITTED', submitted_by: me, submitted_at: now, reviewed_by: null, reviewed_at: null, review_note: null, updated_at: now };
    const reportId = body.reportId && UUID.test(String(body.reportId)) ? String(body.reportId) : null;
    let savedId = reportId;
    if (reportId) {
      const { data: existing } = await admin.from('department_reports').select('id, status').eq('id', reportId).eq('department_id', id).maybeSingle();
      if (!existing) return [404, { ok: false, error: 'Report not found.' }];
      if (existing.status === 'REVIEWED') return [400, { ok: false, error: 'This report has already been reviewed.' }];
      const { error } = await admin.from('department_reports').update({ ...row, period_type: v.periodType, period_start: v.periodStart }).eq('id', reportId);
      if (error) {
        if (String(error.code) === '23505') return [409, { ok: false, error: 'A report for that period already exists.' }];
        throw error;
      }
    } else {
      const { data: created, error } = await admin.from('department_reports').insert({ department_id: id, period_type: v.periodType, period_start: v.periodStart, ...row }).select('id').single();
      if (error) {
        if (String(error.code) === '23505') return [409, { ok: false, error: `The ${periodLabel(v.periodType, v.periodStart)} report has already been submitted.` }];
        return missing(error) || (() => { throw error; })();
      }
      savedId = created.id;
    }
    await audit(admin, id, me, reportId ? 'report.resubmitted' : 'report.submitted', { reportId: savedId, title: v.title });
    await notifyMany(admin, await oversightIds(admin), me, { title: `Report to review: ${dept.name}`, body: v.title, link: '/departments/approvals?tab=reports', sourceId: savedId || undefined });
    return [200, { ok: true, id: savedId }];
  }

  // Dec 4 2026: receipts & attachments on a report (photos or PDFs, up to 5).
  if (action === 'report_attach' || action === 'report_attach_remove') {
    const reportId = String(body.reportId || '');
    if (!UUID.test(reportId)) return [400, { ok: false, error: 'Unknown report.' }];
    const { data: rep, error: repErr } = await admin.from('department_reports').select('id, title, status, submitted_by, attachments').eq('id', reportId).eq('department_id', id).maybeSingle();
    if (repErr) return [503, { ok: false, setupNeeded: true, error: 'Report receipts need a one-time setup. Run supabase/migrations/plcc_departments_roles_receipts.sql in Supabase first.' }];
    if (!rep) return [404, { ok: false, error: 'Report not found.' }];
    const mayEdit = church.isFullRights || church.isOversight || ((perms['reports.submit'] || rep.submitted_by === me) && rep.status !== 'REVIEWED');
    if (!mayEdit) return [403, { ok: false, error: rep.status === 'REVIEWED' ? 'This report has been reviewed; ask a Pastor to change its attachments.' : 'You cannot change this report.' }];
    const list: any[] = Array.isArray(rep.attachments) ? rep.attachments : [];

    if (action === 'report_attach_remove') {
      let path = '';
      try { path = Buffer.from(String(body.attachmentId || ''), 'base64url').toString('utf8'); } catch { path = ''; }
      const target = list.find((a) => a.path === path);
      if (!target) return [404, { ok: false, error: 'That attachment is already gone.' }];
      const { error } = await admin.from('department_reports').update({ attachments: list.filter((a) => a.path !== path), updated_at: now }).eq('id', reportId);
      if (error) throw error;
      await admin.storage.from(RECEIPT_BUCKET).remove([path]).catch(() => undefined);
      await audit(admin, id, me, 'report.attachment_removed', { reportId, title: rep.title, file: target.name });
      return [200, { ok: true }];
    }

    if (list.length >= REPORT_MAX_FILES) return [400, { ok: false, error: `A report can have up to ${REPORT_MAX_FILES} attachments.` }];
    const mime = String(body.mime || '').toLowerCase();
    const ext = RECEIPT_TYPES[mime];
    if (!ext) return [400, { ok: false, error: 'Upload a photo (JPG, PNG, WebP) or a PDF.' }];
    const b64 = String(body.dataBase64 || '').replace(/^data:[^,]+,/, '');
    if (!b64 || !/^[A-Za-z0-9+/=\s]+$/.test(b64)) return [400, { ok: false, error: 'The file could not be read. Please try again.' }];
    const buffer = Buffer.from(b64, 'base64');
    if (!buffer.length) return [400, { ok: false, error: 'The file is empty.' }];
    if (buffer.length > RECEIPT_MAX_BYTES) return [400, { ok: false, error: 'That file is too large. Keep each file under 3 MB.' }];
    const name = String(body.fileName || `receipt.${ext}`).replace(/[^\w.\- ]+/g, '').slice(0, 80) || `receipt.${ext}`;
    const path = `${id}/reports/${reportId}/${Date.now()}.${ext}`;
    const { error: upErr } = await admin.storage.from(RECEIPT_BUCKET).upload(path, buffer, { contentType: mime, upsert: false });
    if (upErr) {
      console.error('[departments] report attachment upload failed:', upErr.message);
      return [503, { ok: false, error: 'The file could not be uploaded right now. Please try again.' }];
    }
    const next = [...list, { path, name, mime, uploadedBy: me, uploadedAt: now }];
    const { error } = await admin.from('department_reports').update({ attachments: next, updated_at: now }).eq('id', reportId);
    if (error) {
      await admin.storage.from(RECEIPT_BUCKET).remove([path]).catch(() => undefined);
      throw error;
    }
    await audit(admin, id, me, 'report.attachment_added', { reportId, title: rep.title, file: name });
    return [200, { ok: true }];
  }

  // Dec 4 2026: delete a report (e.g. written twice or for the wrong month).
  // The Head can delete one not yet reviewed; reviewed reports only by an admin.
  if (action === 'report_delete') {
    const reportId = String(body.reportId || '');
    if (!UUID.test(reportId)) return [400, { ok: false, error: 'Unknown report.' }];
    const { data: rep } = await admin.from('department_reports').select('id, title, status').eq('id', reportId).eq('department_id', id).maybeSingle();
    if (!rep) return [404, { ok: false, error: 'Report not found.' }];
    const structure = church.isStructureAdmin || church.isFullRights;
    if (!structure && myRole !== 'HEAD') return [403, { ok: false, error: 'Only the Head or an admin can delete reports.' }];
    if (rep.status === 'REVIEWED' && !structure) return [403, { ok: false, error: 'This report has been reviewed. Ask an admin to delete it.' }];
    let files: string[] = [];
    try {
      const { data: withFiles } = await admin.from('department_reports').select('attachments').eq('id', reportId).maybeSingle();
      files = (Array.isArray(withFiles?.attachments) ? withFiles.attachments : []).map((a: any) => String(a.path || '')).filter(Boolean);
    } catch { /* no attachments column yet */ }
    const { error } = await admin.from('department_reports').delete().eq('id', reportId).eq('department_id', id);
    if (error) throw error;
    if (files.length) await admin.storage.from(RECEIPT_BUCKET).remove(files).catch(() => undefined);
    await audit(admin, id, me, 'report.deleted', { reportId, title: rep.title });
    return [200, { ok: true }];
  }

  if (action === 'report_review') {
    if (!church.isOversight) return [403, { ok: false, error: 'Only Pastors and the Apostle review reports.' }];
    const reportId = String(body.reportId || '');
    if (!UUID.test(reportId)) return [400, { ok: false, error: 'Unknown report.' }];
    const { data: rep } = await admin.from('department_reports').select('id, title, status, submitted_by').eq('id', reportId).eq('department_id', id).maybeSingle();
    if (!rep) return [404, { ok: false, error: 'Report not found.' }];
    if (rep.status !== 'SUBMITTED') return [400, { ok: false, error: 'This report is not waiting for review.' }];
    if (rep.submitted_by === me && String(ctx.role || '').toUpperCase() !== 'SUPER_ADMIN') return [403, { ok: false, error: 'Another Pastor needs to review a report you wrote.' }];
    const decision = String(body.decision || '');
    if (decision !== 'REVIEWED' && decision !== 'RETURNED') return [400, { ok: false, error: 'Mark reviewed or return it.' }];
    const note = String(body.note || '').trim().slice(0, 1000);
    if (decision === 'RETURNED' && note.length < 3) return [400, { ok: false, error: 'Say what needs to be added or changed.' }];
    const { error } = await admin.from('department_reports').update({ status: decision, reviewed_by: me, reviewed_at: now, review_note: note || null, updated_at: now }).eq('id', reportId);
    if (error) throw error;
    await audit(admin, id, me, decision === 'REVIEWED' ? 'report.reviewed' : 'report.returned', { reportId, title: rep.title, note: note || undefined });
    const leaders = await deptMemberIds(admin, id, ['HEAD', 'ASSISTANT_HEAD']);
    await notifyMany(admin, [rep.submitted_by, ...leaders], me, {
      title: decision === 'REVIEWED' ? `Report reviewed: ${rep.title}` : `Report returned: ${rep.title}`,
      body: note || (decision === 'REVIEWED' ? 'Thank you for reporting.' : ''),
      link: link('reports'),
      sourceId: reportId,
    });
    return [200, { ok: true }];
  }

  // ---------------- Requisitions ----------------
  if (action === 'req_create') {
    if (!perms['requisitions.create']) return [403, { ok: false, error: 'You cannot raise requisitions for this department.' }];
    if (dept.is_active === false) return [400, { ok: false, error: 'This department is archived.' }];
    const parsed = parseRequisition(body);
    if ('error' in parsed) return [400, { ok: false, error: parsed.error }];
    const v = parsed.value;
    if (v.activityId) {
      if (!UUID.test(v.activityId)) return [400, { ok: false, error: 'Unknown activity.' }];
      const { data: act } = await admin.from('department_activities').select('id').eq('id', v.activityId).eq('department_id', id).maybeSingle();
      if (!act) return [400, { ok: false, error: 'That activity is not in this department.' }];
    }
    const heads = await deptMemberIds(admin, id, ['HEAD']);
    const status = initialReqStatus(myRole, heads.length > 0);
    const { data: created, error } = await admin
      .from('department_requisitions')
      .insert({ department_id: id, activity_id: v.activityId, title: v.title, purpose: v.purpose, amount_ugx: v.amountUgx, needed_by: v.neededBy, status, created_by: me })
      .select('id')
      .single();
    if (error) return missing(error) || (() => { throw error; })();
    await audit(admin, id, me, 'requisition.raised', { requisitionId: created.id, title: v.title, amountUgx: v.amountUgx });
    const nextUp = status === 'PENDING_HEAD' ? heads : await financeOfficerIds(admin);
    await notifyMany(admin, nextUp, me, { title: `Requisition to approve: ${v.title}`, body: `${dept.name} · UGX ${v.amountUgx.toLocaleString('en-US')}`, link: status === 'PENDING_HEAD' ? link('requisitions') : '/departments/approvals?tab=requisitions', sourceId: created.id });
    return [200, { ok: true, id: created.id }];
  }

  if (action.startsWith('req_')) {
    const reqId = String(body.requisitionId || '');
    if (!UUID.test(reqId)) return [400, { ok: false, error: 'Unknown requisition.' }];
    const { data: r, error: rErr } = await admin.from('department_requisitions').select('id, department_id, title, amount_ugx, status, created_by, head_by, finance_by, pastor_by').eq('id', reqId).eq('department_id', id).maybeSingle();
    if (rErr) return missing(rErr) || (() => { throw rErr; })();
    if (!r) return [404, { ok: false, error: 'Requisition not found.' }];
    const req = r as ReqRow;
    const fin = await isFinanceOfficer(admin, me, ctx.role);
    const amount = `UGX ${Number(req.amount_ugx).toLocaleString('en-US')}`;

    if (action === 'req_decide') {
      const check = canActOnReq({ req, actorId: me, actorDeptRole: myRole, church, isFinanceOfficer: fin });
      if ('reason' in check) return [403, { ok: false, error: check.reason }];
      const decision = String(body.decision || '');
      const note = String(body.note || '').trim().slice(0, 500);
      if (decision !== 'APPROVE' && decision !== 'REJECT') return [400, { ok: false, error: 'Approve or send back.' }];
      if (decision === 'REJECT') {
        if (note.length < 3) return [400, { ok: false, error: 'Say why it is being sent back.' }];
        const { error } = await admin.from('department_requisitions').update({ status: 'REJECTED', rejected_by: me, rejected_at: now, rejected_stage: check.stage, reject_note: note, updated_at: now }).eq('id', reqId).eq('status', req.status);
        if (error) throw error;
        await audit(admin, id, me, 'requisition.rejected', { requisitionId: reqId, title: req.title, stage: check.stage, note });
        await notifyMany(admin, [req.created_by || '', ...(await deptMemberIds(admin, id, ['HEAD']))], me, { title: `Requisition sent back: ${req.title}`, body: note, link: link('requisitions'), sourceId: reqId });
        return [200, { ok: true }];
      }
      const next = nextReqStatus(req.status)!;
      const stamp: Record<string, unknown> = check.stage === 'HEAD' ? { head_by: me, head_at: now } : check.stage === 'FINANCE' ? { finance_by: me, finance_at: now, finance_note: note || null } : { pastor_by: me, pastor_at: now };
      const { error } = await admin.from('department_requisitions').update({ status: next, ...stamp, updated_at: now }).eq('id', reqId).eq('status', req.status);
      if (error) throw error;
      await audit(admin, id, me, `requisition.${check.stage.toLowerCase()}_approved`, { requisitionId: reqId, title: req.title, amountUgx: req.amount_ugx });
      if (next === 'PENDING_FINANCE') {
        await notifyMany(admin, await financeOfficerIds(admin), me, { title: `Requisition to check: ${req.title}`, body: `${dept.name} · ${amount}`, link: '/departments/approvals?tab=requisitions', sourceId: reqId });
      } else if (next === 'PENDING_PASTOR') {
        await notifyMany(admin, await oversightIds(admin), me, { title: `Requisition for final approval: ${req.title}`, body: `${dept.name} · ${amount}`, link: '/departments/approvals?tab=requisitions', sourceId: reqId });
      } else {
        await notifyMany(admin, [req.created_by || '', ...(await deptMemberIds(admin, id, ['HEAD', 'TREASURER']))], me, { title: `Requisition approved: ${req.title}`, body: `${amount} · Finance will arrange payment`, link: link('requisitions'), sourceId: reqId });
        await notifyMany(admin, await financeOfficerIds(admin), me, { title: `Ready to pay: ${req.title}`, body: `${dept.name} · ${amount}`, link: '/departments/approvals?tab=requisitions', sourceId: reqId });
      }
      return [200, { ok: true, status: next }];
    }

    if (action === 'req_paid') {
      if (!canMarkPaid({ req, actorId: me, isFinanceOfficer: fin })) return [403, { ok: false, error: 'Only Finance can record payment of an approved requisition.' }];
      const reference = String(body.reference || '').trim().slice(0, 120);
      if (reference.length < 2) return [400, { ok: false, error: 'Add a payment reference (e.g. Mobile Money ID or voucher number).' }];
      const { error } = await admin.from('department_requisitions').update({ status: 'PAID', paid_by: me, paid_at: now, paid_reference: reference, updated_at: now }).eq('id', reqId).eq('status', 'APPROVED');
      if (error) throw error;
      await audit(admin, id, me, 'requisition.paid', { requisitionId: reqId, title: req.title, amountUgx: req.amount_ugx, reference });
      await notifyMany(admin, [req.created_by || '', ...(await deptMemberIds(admin, id, ['HEAD', 'TREASURER']))], me, { title: `Paid: ${req.title}`, body: `${amount} · Ref ${reference}`, link: link('requisitions'), sourceId: reqId });
      return [200, { ok: true }];
    }

    // Dec 13 2026: receipts / quotes — up to 5, from the moment it is raised (not on cancelled ones).
    if (action === 'req_receipt' || action === 'req_receipt_remove') {
      const mayAttach = req.created_by === me || fin || church.isOversight || church.isFullRights || perms['finance.view'];
      if (!mayAttach) return [403, { ok: false, error: 'You cannot change the receipts on this requisition.' }];
      if (req.status === 'CANCELLED') return [400, { ok: false, error: 'This requisition was cancelled.' }];
      let legacyPath: string | null = null;
      let list: any[] = [];
      let hasList = true;
      const full = await admin.from('department_requisitions').select('receipt_path, receipts').eq('id', reqId).maybeSingle();
      if (full.error) {
        hasList = false;
        const old = await admin.from('department_requisitions').select('receipt_path').eq('id', reqId).maybeSingle();
        if (old.error) return [503, { ok: false, setupNeeded: true, error: 'Receipts need a one-time setup. Run supabase/migrations/plcc_departments_roles_receipts.sql in Supabase first.' }];
        legacyPath = old.data?.receipt_path || null;
      } else {
        legacyPath = full.data?.receipt_path || null;
        list = Array.isArray(full.data?.receipts) ? full.data.receipts : [];
      }

      if (action === 'req_receipt_remove') {
        let path = '';
        if (body.attachmentId) {
          try { path = Buffer.from(String(body.attachmentId), 'base64url').toString('utf8'); } catch { path = ''; }
        } else {
          path = legacyPath || '';
        }
        if (path && path === legacyPath) {
          const { error } = await admin.from('department_requisitions').update({ receipt_path: null, receipt_name: null, receipt_uploaded_by: null, receipt_uploaded_at: null, updated_at: now }).eq('id', reqId);
          if (error) throw error;
        } else {
          const target = list.find((x) => x?.path === path);
          if (!target) return [404, { ok: false, error: 'That receipt is already gone.' }];
          const { error } = await admin.from('department_requisitions').update({ receipts: list.filter((x) => x?.path !== path), updated_at: now }).eq('id', reqId);
          if (error) throw error;
        }
        await admin.storage.from(RECEIPT_BUCKET).remove([path]).catch(() => undefined);
        await audit(admin, id, me, 'requisition.receipt_removed', { requisitionId: reqId, title: req.title });
        return [200, { ok: true }];
      }

      const count = list.length + (legacyPath ? 1 : 0);
      if (!hasList && legacyPath) return [503, { ok: false, setupNeeded: true, error: REQ_RECEIPTS_SETUP }];
      if (count >= REQ_MAX_RECEIPTS) return [400, { ok: false, error: `A requisition can have up to ${REQ_MAX_RECEIPTS} receipts.` }];
      const mime = String(body.mime || '').toLowerCase();
      const ext = RECEIPT_TYPES[mime];
      if (!ext) return [400, { ok: false, error: 'Upload a photo (JPG, PNG, WebP) or a PDF.' }];
      const b64 = String(body.dataBase64 || '').replace(/^data:[^,]+,/, '');
      if (!b64 || !/^[A-Za-z0-9+/=\s]+$/.test(b64)) return [400, { ok: false, error: 'The file could not be read. Please try again.' }];
      const buffer = Buffer.from(b64, 'base64');
      if (!buffer.length) return [400, { ok: false, error: 'The file is empty.' }];
      if (buffer.length > RECEIPT_MAX_BYTES) return [400, { ok: false, error: 'That file is too large. Keep receipts under 3 MB.' }];
      const name = String(body.fileName || `receipt.${ext}`).replace(/[^\w.\- ]+/g, '').slice(0, 80) || `receipt.${ext}`;
      const path = `${id}/${reqId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await admin.storage.from(RECEIPT_BUCKET).upload(path, buffer, { contentType: mime, upsert: false });
      if (upErr) {
        console.error('[departments] receipt upload failed:', upErr.message);
        return [503, { ok: false, error: 'The receipt could not be uploaded right now. Please try again.' }];
      }
      // Without the Dec 13 column, the first receipt still saves the old way.
      const { error } = hasList
        ? await admin.from('department_requisitions').update({ receipts: [...list, { path, name, mime, uploadedBy: me, uploadedAt: now }], updated_at: now }).eq('id', reqId)
        : await admin.from('department_requisitions').update({ receipt_path: path, receipt_name: name, receipt_uploaded_by: me, receipt_uploaded_at: now, updated_at: now }).eq('id', reqId);
      if (error) {
        await admin.storage.from(RECEIPT_BUCKET).remove([path]).catch(() => undefined);
        throw error;
      }
      await audit(admin, id, me, 'requisition.receipt_added', { requisitionId: reqId, title: req.title, file: name });
      return [200, { ok: true }];
    }

    if (action === 'req_cancel') {
      if (!canCancelReq({ req, actorId: me, church, actorDeptRole: myRole })) return [403, { ok: false, error: 'You cannot cancel this requisition.' }];
      const { error } = await admin.from('department_requisitions').update({ status: 'CANCELLED', updated_at: now }).eq('id', reqId);
      if (error) throw error;
      await audit(admin, id, me, 'requisition.cancelled', { requisitionId: reqId, title: req.title });
      return [200, { ok: true }];
    }

    if (action === 'req_resubmit') {
      if (req.status !== 'REJECTED' || req.created_by !== me || !perms['requisitions.create']) return [403, { ok: false, error: 'Only the person who raised it can resubmit a sent-back requisition.' }];
      const parsed = parseRequisition(body);
      if ('error' in parsed) return [400, { ok: false, error: parsed.error }];
      const v = parsed.value;
      const heads = await deptMemberIds(admin, id, ['HEAD']);
      const status = initialReqStatus(myRole, heads.length > 0);
      const { error } = await admin.from('department_requisitions').update({
        title: v.title, purpose: v.purpose, amount_ugx: v.amountUgx, needed_by: v.neededBy, status,
        head_by: null, head_at: null, finance_by: null, finance_at: null, finance_note: null, pastor_by: null, pastor_at: null,
        rejected_by: null, rejected_at: null, rejected_stage: null, reject_note: null, updated_at: now,
      }).eq('id', reqId);
      if (error) throw error;
      await audit(admin, id, me, 'requisition.resubmitted', { requisitionId: reqId, title: v.title, amountUgx: v.amountUgx });
      const nextUp = status === 'PENDING_HEAD' ? heads : await financeOfficerIds(admin);
      await notifyMany(admin, nextUp, me, { title: `Requisition to approve: ${v.title}`, body: `${dept.name} · UGX ${v.amountUgx.toLocaleString('en-US')} · resubmitted`, link: status === 'PENDING_HEAD' ? link('requisitions') : '/departments/approvals?tab=requisitions', sourceId: reqId });
      return [200, { ok: true }];
    }
  }

  return null;
}
