/** PLCC Core Departments — client helpers (Nov 25 2026). Server: api/_utils/departments/handler.ts */
import { getAuthHeaders, parseApiJson } from './api';
import type { DeptPermission, DeptRole } from '../api/_utils/departments/access';

export {
  DEPT_ROLES,
  DEPT_ROLE_LABELS,
  DEPT_PERMISSIONS,
  DEPT_PERMISSION_LABELS,
  LEADER_ASSIGNABLE,
  HEAD_ASSIGNABLE,
} from '../api/_utils/departments/access';
export type { DeptPermission, DeptRole };
import type { SidebarWidget } from '../api/_utils/departments/sidebar';
export type { SidebarWidget };

export type ChurchAccess = { isStructureAdmin: boolean; isOversight: boolean; isFinance: boolean; isFinanceOfficer?: boolean; isFullRights?: boolean };

export type DepartmentSummary = {
  id: string;
  slug: string;
  name: string;
  mission: string;
  coreValues: string[];
  responsibilities: string[];
  accountability: string[];
  color: string;
  icon: string;
  isActive: boolean;
  memberCount: number;
  head: { userId: string; name: string } | null;
  myRole: DeptRole | null;
};

export type DepartmentMember = { userId: string; name: string; deptRole: DeptRole; title: string | null; joinedAt: string; customRoleId?: string | null; customRoleLabel?: string | null };
/** Dec 4 2026: a role a department adds itself, with its own rights (rights shown to admins). */
export type CustomRoleInfo = { id: string; label: string; permissions?: DeptPermission[] };
export type RolesSetup = { ready: boolean; matrix: Record<DeptRole, DeptPermission[]>; churchMatrix: Record<DeptRole, DeptPermission[]>; overrides: { dept_role: string; permission: string; allowed: boolean }[] };
export type ReqReceipt = { id?: string; name: string; mime?: string; uploadedByName: string | null; uploadedAt: string | null; url: string | null };
export type AuditEntry = { id: number; actor: string; action: string; details: Record<string, any>; at: string };

export type ActivityStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
export type Activity = {
  id: string;
  departmentId: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string | null;
  budgetUgx: number | null;
  status: ActivityStatus;
  visibleToChurch?: boolean;
  createdBy: string | null;
  createdByName: string;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  completionNote: string | null;
  department?: { id: string; name: string; color: string; icon: string };
};
export type Announcement = { id: string; title: string; body: string; pinned: boolean; isPublic?: boolean; createdBy: string | null; createdByName: string; createdAt: string; linkUrl?: string | null; linkLabel?: string | null; audience?: 'department' | 'leaders' | 'public' | 'all_departments' };

export type AttStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED';
export type AttendanceSession = { id: string; activityId: string | null; title: string; heldOn: string; recordedByName: string; present: number; absent: number; excused: number; marks?: { userId: string; status: AttStatus }[] };
export type MyAttendance = { rate: number | null; sessions: { id: string; title: string; heldOn: string; status: AttStatus }[] };
export type ReportType = 'MONTHLY' | 'QUARTERLY' | 'SPECIAL';
export type Report = {
  id: string; departmentId: string; periodType: ReportType; periodStart: string; periodLabel: string; title: string;
  summary: string; achievements: string; challenges: string; plans: string; supportNeeded: string;
  status: 'SUBMITTED' | 'REVIEWED' | 'RETURNED'; submittedBy: string | null; submittedByName: string; submittedAt: string;
  reviewedByName: string | null; reviewedAt: string | null; reviewNote: string | null;
  attachments?: ReportAttachment[];
  department?: { id: string; name: string; color: string; icon: string };
};
export type ReportAttachment = { id: string; name: string; mime: string; url: string | null; uploadedByName: string; uploadedAt: string | null };
export type ReqStatus = 'PENDING_HEAD' | 'PENDING_FINANCE' | 'PENDING_PASTOR' | 'APPROVED' | 'PAID' | 'REJECTED' | 'CANCELLED';
export type Requisition = {
  id: string; departmentId: string; activityId: string | null; title: string; purpose: string; amountUgx: number; neededBy: string | null;
  status: ReqStatus; createdBy: string | null; createdByName: string | null; headBy: string | null; headByName: string | null; headAt: string | null;
  financeBy: string | null; financeByName: string | null; financeAt: string | null; financeNote: string | null; pastorByName: string | null; pastorAt: string | null;
  rejectedByName: string | null; rejectedStage: string | null; rejectNote: string | null; paidByName: string | null; paidAt: string | null; paidReference: string | null; createdAt: string;
  receipt?: ReqReceipt | null;
  /** Dec 13 2026: receipts / quotes, up to 5, from the moment it is raised. */
  receipts?: ReqReceipt[];
  department?: { id: string; name: string; color: string; icon: string };
};
export type Performance = {
  attendanceRate: number | null; sessions: number; activitiesApproved: number; activitiesCompleted: number; completionRate: number | null;
  reportsDue: number; reportsSubmitted: number; reportRate: number; openRequisitions: number; score: number | null;
};

export type TeamAssignment = {
  id: string;
  userId: string;
  activityId: string;
  duty: string;
  reportingAt: string;
  instructions: string;
  response: 'PENDING' | 'CONFIRMED' | 'DECLINED';
};

export type ShiftPerson = { userId: string; name: string; status: 'ASSIGNED' | 'CONFIRMED' | 'DECLINED'; signedUp: boolean; note: string };
export type TeamShift = {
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

export type DepartmentDetail = {
  /** Dec 12 2026: the department's workspace (published, plus the draft for customizers). */
  workspace?: import('./workspace').WorkspacePayload;
  /** Dec 12 2026: the Ministry Discovery page (members who have not joined see this). */
  discovery?: import('./discovery').DiscoveryPayload;
  /** Dec 10 2026: this department's Overview sidebar. widgets null = not customised yet. */
  sidebar?: { ready: boolean; widgets: SidebarWidget[] | null };
  /** Team rota (Dec 2026). null = not set up yet; undefined = an older server. */
  shifts?: TeamShift[] | null;
  actingHead?: { userId: string; name: string; endsAt: string } | null;
  canSetActingHead?: boolean;
  canInviteToKaLink?: boolean;
  /** Dec 11 2026: Head / Assistant Head / admin may create the department's Ka Link room. */
  canCreateKaLinkRoom?: boolean;
  /** The department's Ka Link room (members, leads and leadership see it). */
  kaLinkRoom?: { channelId: string; name: string } | null;
  kaLink?: { channelId: string | null; rooms: { id: string; name: string }[] } | null;
  phase3Ready: boolean;
  attendance: AttendanceSession[] | null;
  myAttendance: MyAttendance | null;
  reports: Report[] | null;
  requisitions: Requisition[] | null;
  performance: Performance | null;
  me: ChurchAccess;
  me_id: string;
  phase2Ready: boolean;
  activities: Activity[] | null;
  publishedActivities: Pick<Activity, 'id' | 'title' | 'description' | 'location' | 'startsAt' | 'endsAt'>[];
  announcements: Announcement[] | null;
  /** Events with an RSVP page, for the "RSVP now" button on announcements. */
  rsvpEvents?: { id: string; name: string; date: string }[];
  /** Church leadership / Administration may send one announcement to every department. */
  canPostAllDepartments?: boolean;
  assignments: TeamAssignment[] | null;
  canSchedule: boolean;
  joins: { requested: boolean; requests: { userId: string; name: string }[] } | null;
  department: Omit<DepartmentSummary, 'memberCount' | 'head' | 'myRole'>;
  myRole: DeptRole | null;
  can: Record<DeptPermission, boolean>;
  leadership: DepartmentMember[];
  members: DepartmentMember[] | null;
  memberCount: number;
  amIMember: boolean;
  audit: AuditEntry[] | null;
  myCustomRole?: { id: string; label: string } | null;
  customRoles?: CustomRoleInfo[] | null;
  rolesSetup?: RolesSetup | null;
};

const URL_BASE = '/api/vault?resource=departments';

export class DepartmentsError extends Error {
  setupNeeded: boolean;
  constructor(message: string, setupNeeded = false) {
    super(message);
    this.setupNeeded = setupNeeded;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: await getAuthHeaders() });
  const data = await parseApiJson<any>(res);
  if (!res.ok || data?.ok === false) throw new DepartmentsError(data?.error || 'Something went wrong. Please try again.', Boolean(data?.setupNeeded));
  return data as T;
}

export const departmentsApi = {
  list: () => request<{ me: ChurchAccess; departments: DepartmentSummary[]; pendingApprovals: number; showApprovals: boolean }>(URL_BASE),
  approvals: () => request<{ me: ChurchAccess; roles: { oversight: boolean; finance: boolean; head: boolean }; phase3Ready: boolean; history?: { approved: number; returned: number; recent: { id: string; title: string; outcome: 'approved' | 'returned'; createdAt: string }[] } | null; activities: Activity[]; requisitions: Requisition[]; reports: Report[] }>(`${URL_BASE}&view=approvals`),
  performance: () => request<{ departments: { id: string; name: string; color: string; icon: string; headName: string | null; memberCount: number; performance: Performance }[] }>(`${URL_BASE}&view=performance`),
  get: (id: string) => request<DepartmentDetail>(`${URL_BASE}&id=${encodeURIComponent(id)}`),
  matrix: () => request<{ matrix: Record<DeptRole, DeptPermission[]> }>(`${URL_BASE}&view=matrix`),
  createKaLinkInvite: (id: string, scope: 'room' | 'call', recipientUserId?: string) =>
    request<{ ok: true; invite: string }>(URL_BASE, {
      method: 'POST',
      body: JSON.stringify({ action: 'create_ka_link_invite', id, scope, recipientUserId }),
    }),
  post: (body: Record<string, unknown>) => request<{ ok: true; id?: string }>(URL_BASE, { method: 'POST', body: JSON.stringify(body) }),
};

export async function searchPeople(q: string, departmentId?: string): Promise<{ id: string; name: string; role?: string }[]> {
  if (q.trim().length < 2) return [];
  if (departmentId) {
    // Dec 4 2026: department search works for Heads (the chat picker is admin-only).
    const data = await request<{ people: { id: string; name: string }[] }>(`${URL_BASE}&id=${encodeURIComponent(departmentId)}&view=people&q=${encodeURIComponent(q.trim())}`);
    return data.people || [];
  }
  const res = await fetch(`/api/vault?resource=community&subResource=chat&subResource=member-picker&q=${encodeURIComponent(q.trim())}`, {
    headers: await getAuthHeaders(),
  });
  const data = await parseApiJson<any>(res);
  return Array.isArray(data) ? data.slice(0, 8) : [];
}

/** Uganda time (EAT, UTC+3) helpers: activities are planned and shown in church time. */
export const KAMPALA = 'Africa/Kampala';
export function kampalaParts(iso: string): { date: string; time: string } {
  const d = new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}
export function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: KAMPALA, weekday: 'short', day: 'numeric', month: 'short' });
}
export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone: KAMPALA, hour: 'numeric', minute: '2-digit', hour12: true });
}
export function fmtUgx(n: number) {
  return `UGX ${n.toLocaleString('en-US')}`;
}

/** Plain-English line for one audit entry. */
export function describeAudit(e: AuditEntry, nameOf: (userId: string) => string): string {
  const d = e.details || {};
  const role = (r: string | null | undefined) => (r ? String(r).replace(/_/g, ' ').toLowerCase() : '');
  switch (e.action) {
    case 'department.created': return `created the department`;
    case 'department.updated': return `updated ${(d.fields || []).map((f: string) => f.replace(/([A-Z])/g, ' $1').toLowerCase()).join(', ')}`;
    case 'member.added': return `added ${nameOf(d.userId)} as ${role(d.to)}`;
    case 'member.removed': return `removed ${nameOf(d.userId)}`;
    case 'acting_head.assigned': return `assigned ${nameOf(String(d.userId))} as Acting Head`;
    case 'acting_head.ended': return 'ended the Acting Head assignment';
    case 'member.role_changed': return `changed ${nameOf(d.userId)} from ${role(d.from)} to ${role(d.to)}`;
    case 'activity.submitted': return `submitted “${d.title}” for approval`;
    case 'activity.edited': return `edited “${d.title}”`;
    case 'activity.resubmitted': return `resubmitted “${d.title}”`;
    case 'activity.approved': return `approved “${d.title}”`;
    case 'activity.rejected': return `sent back “${d.title}”${d.note ? `: ${d.note}` : ''}`;
    case 'activity.cancelled': return `cancelled “${d.title}”`;
    case 'activity.completed': return `marked “${d.title}” as done`;
    case 'attendance.recorded': return `recorded attendance for “${d.title}” (${d.present}/${d.total} present)`;
    case 'attendance.updated': return `updated attendance for “${d.title}”`;
    case 'attendance.deleted': return `deleted attendance for “${d.title}”`;
    case 'report.submitted': return `submitted “${d.title}”`;
    case 'report.resubmitted': return `resubmitted “${d.title}”`;
    case 'report.reviewed': return `reviewed “${d.title}”`;
    case 'report.returned': return `returned “${d.title}”${d.note ? `: ${d.note}` : ''}`;
    case 'requisition.raised': return `raised a requisition “${d.title}” (${fmtUgx(Number(d.amountUgx || 0))})`;
    case 'requisition.head_approved': return `approved “${d.title}” as Head`;
    case 'requisition.finance_approved': return `checked “${d.title}” for Finance`;
    case 'requisition.pastor_approved': return `gave final approval to “${d.title}”`;
    case 'requisition.rejected': return `sent back “${d.title}”${d.note ? `: ${d.note}` : ''}`;
    case 'requisition.paid': return `recorded payment of “${d.title}” (ref ${d.reference})`;
    case 'requisition.cancelled': return `cancelled “${d.title}”`;
    case 'requisition.resubmitted': return `resubmitted “${d.title}”`;
    case 'announcement.posted': return `posted “${d.title}”`;
    case 'announcement.deleted': return `deleted the announcement “${d.title}”`;
    case 'announcement.pinned': return `pinned “${d.title}”`;
    case 'announcement.unpinned': return `unpinned “${d.title}”`;
    // Dec 4 2026: roles & rights per department, custom roles, receipts.
    case 'department.permission_changed': return `${d.allowed ? 'turned on' : 'turned off'} “${d.right}” for ${d.role}`;
    case 'department.permissions_reset': return `reset roles & rights to the church-wide settings`;
    case 'department.role_created': return `added the role “${d.role}”`;
    case 'department.role_updated': return d.renamedFrom ? `renamed the role “${d.renamedFrom}” to “${d.role}”` : `changed the rights of “${d.role}”`;
    case 'department.role_deleted': return `deleted the role “${d.role}”`;
    case 'member.custom_role': return d.role ? `gave ${nameOf(d.userId)} the role “${d.role}”` : `removed ${nameOf(d.userId)}'s extra role${d.previous ? ` “${d.previous}”` : ''}`;
    case 'requisition.receipt_added': return `added a receipt to “${d.title}”`;
    case 'requisition.receipt_replaced': return `replaced the receipt on “${d.title}”`;
    case 'requisition.receipt_removed': return `removed the receipt from “${d.title}”`;
    case 'report.deleted': return `deleted the report “${d.title}”`;
    case 'activity.deleted': return `deleted the activity “${d.title}”`;
    case 'report.attachment_added': return `added a receipt to the report “${d.title}”`;
    case 'department.sidebar_updated': return `rearranged the Overview sidebar`;
    case 'department.sidebar_reset': return `reset the Overview sidebar to the starter layout`;
    case 'report.attachment_removed': return `removed a receipt from the report “${d.title}”`;
    default: return e.action.replace(/[._]/g, ' ');
  }
}

export function pct(n: number | null | undefined): string {
  return n == null ? '—' : `${Math.round(n * 100)}%`;
}
