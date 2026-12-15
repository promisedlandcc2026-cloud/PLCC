import { isDepartmentKaLinkRoom, isMinistryOversightRole, slugifyChannelName } from '../communityChatSecurity.js';
import { canaanOrigin } from '../plccOrigins.js';
import { RSVP_LINK_LABEL, cleanAnnouncementLink, rsvpLinkFor } from '../../../lib/announcementLink.js';

/**
 * Dec 11 2026: church leadership (and the Administration department) may send one announcement
 * to every department at once — e.g. a sign-up for the Crossover.
 */
const ALL_DEPT_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'PASTOR', 'APOSTLE', 'ADMIN_STAFF', 'SECRETARY', 'ASST_SECRETARY', 'FIRST_LADY']);
async function mayPostToAllDepartments(admin: any, me: string, role: string | null | undefined): Promise<boolean> {
  if (ALL_DEPT_ROLES.has(String(role || '').toUpperCase())) return true;
  const { data } = await admin.from('department_members').select('department_id, departments!inner(slug)')
    .eq('user_id', me).eq('departments.slug', 'administration').limit(1);
  return Boolean(data && data.length);
}

/**
 * One announcement in every active department (Dec 11 2026): each team sees its own copy, and
 * every person's bell rings once (even if they serve in several departments).
 */
async function postToEveryDepartment(
  admin: any,
  me: string,
  v: { title: string; body: string; pinned: boolean },
  button: { url: string; label: string } | null,
  leadersOnly: boolean,
): Promise<{ departments: number; people: number } | { status: number; error: string }> {
  const { data: depts, error: dErr } = await admin.from('departments').select('id, name').eq('is_active', true);
  if (dErr) throw dErr;
  if (!(depts || []).length) return { status: 400, error: 'There are no active departments.' };
  const rows = (depts || []).map((dd: any) => ({
    department_id: dd.id, title: v.title, body: v.body, pinned: v.pinned, created_by: me,
    ...(button ? { link_url: button.url, link_label: button.label } : {}),
    ...(leadersOnly ? { audience: 'leaders' } : {}),
  }));
  const { data: made, error: mErr } = await admin.from('department_announcements').insert(rows).select('id, department_id');
  if (mErr) {
    if (['42703', 'PGRST204'].includes(mErr.code) && /audience|link_(url|label)/.test(mErr.message)) {
      return { status: 503, error: 'This needs a one-time database update (announcement_links.sql and department_announcement_audience.sql).' };
    }
    throw mErr;
  }
  const notified = new Set<string>([me]);
  for (const m of made || []) {
    const ids = (await deptMemberIds(admin, m.department_id, leadersOnly ? [...LEADER_ROLES] : undefined)).filter((u) => !notified.has(u));
    ids.forEach((u) => notified.add(u));
    if (ids.length) await notifyMany(admin, ids, me, { title: v.title, body: v.body.slice(0, 160), link: `/departments/${m.department_id}?tab=communication`, sourceId: m.id });
  }
  return { departments: (made || []).length, people: notified.size - 1 };
}

/** Events with an RSVP page from two days ago onward (for announcement buttons). */
async function upcomingRsvpEvents(admin: any): Promise<{ id: string; name: string; date: string }[]> {
  const since = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
  const { data } = await admin.from('events').select('id, name, date').eq('rsvp_enabled', true).gte('date', since).order('date').limit(60);
  return (data || []).map((e: any) => ({ id: String(e.id), name: String(e.name || 'Event'), date: String(e.date || '') }));
}
import { searchDepartmentPeople } from './peopleSearch.js';
/**
 * PLCC Core Departments API (Nov 25 2026), Phase 1.
 *   GET  /api/vault?resource=departments                 → directory + what I can do
 *   GET  /api/vault?resource=departments&id=<uuid>       → one department's dashboard
 *   GET  /api/vault?resource=departments&view=matrix     → permission matrix (structure admins)
 *   POST /api/vault?resource=departments  { action, ... } → changes (all checked + audited)
 * Tables: supabase/migrations/plcc_departments.sql (server-only).
 */
import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin, verifyAuth } from '../auth.js';
import {
  DEPT_PERMISSIONS,
  DEPT_ROLES,
  canAssignRole,
  churchAccess,
  cleanList,
  departmentPermissions,
  isBlockedRole,
  isDeptPermission,
  isDeptRole,
  slugify,
  type DeptRole,
} from './access.js';
import {
  canCancelActivity,
  canCompleteActivity,
  canDecide,
  canEditActivity,
  formatKampala,
  parseActivityInput,
  parseAnnouncement,
  visibleActivityStatuses,
  type ActivityRow,
} from './workflow.js';
import { handleAssignmentAction, loadAssignments } from './assignments.js';
import { handleShiftAction, loadShifts } from './shifts.js';
import { handleJoinAction, loadJoinRequests } from './joinRequests.js';
import { handleRolesAction } from './roles.js';
import { cleanSidebar, sidebarForViewer } from './sidebar.js';
import { handleWorkspaceAction, loadWorkspace } from './workspaceStore.js';
import { handleDiscoveryAction, loadDiscovery } from './discoveryStore.js';
import type { WorkspaceViewer } from './workspace.js';
import { handlePhase3Action, isFinanceOfficer, loadPerformanceOverview, loadPhase3, loadQueues } from './phase3.js';
import { ACT_COLS, PHASE2_MSG, UUID, audit, deptMemberIds, effectiveDepartmentRole, isMissingTable, loadCustomRoles, loadDeptOverrides, loadMatrix, loadMemberRows, namesFor, notifyMany, oversightIds, shapeActivity } from './common.js';

const COLOR = /^#[0-9a-f]{6}$/i;
const SETUP_MSG = 'Departments are not set up yet. Run supabase/migrations/plcc_departments.sql in Supabase first.';
const DEPT_COLS = 'id, slug, name, mission, core_values, responsibilities, accountability, color, icon, sort_order, is_active, updated_at';

const SIDEBAR_SETUP_MSG = 'Custom sidebars need a quick database update. Run supabase/migrations/20261210120000_department_sidebar.sql in Supabase first.';
const LEADER_ROLES = new Set(['HEAD', 'ASSISTANT_HEAD', 'SECRETARY', 'TREASURER']);

/** Dec 10 2026: departments.sidebar may not exist yet on an older database. */
function isSidebarMissing(error: any): boolean {
  return ['42703', 'PGRST204'].includes(error?.code) || String(error?.message || '').includes('sidebar');
}

/** This department's saved sidebar, trimmed to what this viewer may see. */
async function loadSidebar(admin: any, id: string, viewer: { canEdit: boolean; isMember: boolean; isLeader: boolean }) {
  const { data, error } = await admin.from('departments').select('sidebar').eq('id', id).maybeSingle();
  if (error) {
    if (isSidebarMissing(error)) return { ready: false, widgets: null };
    throw error;
  }
  const saved = data?.sidebar == null ? null : cleanSidebar(data.sidebar, false);
  return { ready: true, widgets: sidebarForViewer(saved, viewer), raw: data?.sidebar ?? null };
}

/**
 * Dec 12 2026: who this person is in a department's workspace. "Customize workspace" is a normal
 * department right (Roles & rights); archived departments are customized by church admins only.
 */
function workspaceViewer(church: ReturnType<typeof churchAccess>, myRole: DeptRole | null, perms: Record<string, boolean>, active: boolean): WorkspaceViewer {
  const leadership = church.isOversight || church.isStructureAdmin || Boolean(church.isFullRights);
  return {
    canCustomize: Boolean(perms['workspace.customize']) && (active || church.isStructureAdmin || Boolean(church.isFullRights)),
    isMember: Boolean(myRole),
    isLeader: (myRole !== null && LEADER_ROLES.has(myRole)) || leadership,
    isHead: myRole === 'HEAD' || myRole === 'ASSISTANT_HEAD' || leadership,
  };
}

function isActivityVisibilityMissing(error: any): boolean {
  return ['42703', 'PGRST204'].includes(error?.code) && String(error?.message).includes('visible_to_church');
}

function shapeDept(d: any) {
  return {
    id: d.id,
    slug: d.slug,
    name: d.name,
    mission: d.mission || '',
    coreValues: d.core_values || [],
    responsibilities: d.responsibilities || [],
    accountability: d.accountability || [],
    color: d.color || '#0f3d2c',
    icon: d.icon || 'Users',
    isActive: d.is_active !== false,
    updatedAt: d.updated_at || null,
  };
}

export async function handleDepartments(req: any, res: any, injected?: { admin: any; verify: typeof verifyAuth }) {
  res.setHeader('Cache-Control', 'private, no-store');
  const admin = injected?.admin || getSupabaseAdmin();
  if (!admin) return res.status(503).json({ ok: false, error: 'Departments are unavailable right now.' });
  const auth = await (injected?.verify || verifyAuth)(req, admin);
  if (auth.unavailable) return res.status(503).json({ ok: false, error: 'Sign-in verification unavailable. Please try again.' });
  if (!auth.user) return res.status(401).json({ ok: false, error: 'Please sign in.' });
  if (isBlockedRole(auth.role)) return res.status(403).json({ ok: false, error: 'Departments open once your account is approved.' });

  const me = auth.user.id;
  const church = churchAccess(auth.role);

  try {
    if (req.method === 'GET') return await handleGet(req, res, admin, me, church, auth.role);
    if (req.method === 'POST') return await handlePost(req, res, admin, me, church, auth.role);
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  } catch (e: any) {
    if (isMissingTable(e)) return res.status(503).json({ ok: false, setupNeeded: true, error: SETUP_MSG });
    console.error('[departments]', e?.message || e);
    return res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' });
  }
}

async function handleGet(req: any, res: any, admin: any, me: string, church: ReturnType<typeof churchAccess>, role: string | null) {
  const q = req.query || {};
  const view = String(Array.isArray(q.view) ? q.view[0] : q.view || '');
  const id = String(Array.isArray(q.id) ? q.id[0] : q.id || '');

  if (view === 'matrix') {
    if (!church.isStructureAdmin) return res.status(403).json({ ok: false, error: 'Only admins manage department permissions.' });
    const matrix = await loadMatrix(admin);
    const out: Record<string, string[]> = {};
    for (const r of DEPT_ROLES) out[r] = [...matrix[r]];
    return res.status(200).json({ ok: true, matrix: out });
  }

  if (view === 'performance') {
    if (!church.isOversight && !church.isStructureAdmin) return res.status(403).json({ ok: false, error: 'Only Pastors, the Apostle and admins see church-wide performance.' });
    try {
      return res.status(200).json({ ok: true, departments: await loadPerformanceOverview(admin) });
    } catch (e) {
      if (isMissingTable(e)) return res.status(503).json({ ok: false, setupNeeded: true, error: 'Performance needs Phase 3. Run supabase/migrations/plcc_departments_phase3.sql in Supabase first.' });
      throw e;
    }
  }

  if (view === 'approvals') {
    const financeOfficer = await isFinanceOfficer(admin, me, role);
    const queues = await loadQueues(admin, { me, church, financeOfficer });
    if (!church.isOversight && !financeOfficer && !queues.isHead) return res.status(403).json({ ok: false, error: 'Approvals are for Pastors, the Apostle, Finance and department Heads.' });
    let activities: any[] = [];
    if (church.isOversight) {
      const { data: acts, error } = await admin.from('department_activities').select(ACT_COLS).eq('status', 'PENDING').order('starts_at').limit(200);
      if (error) {
        if (isMissingTable(error)) return res.status(503).json({ ok: false, setupNeeded: true, error: PHASE2_MSG });
        throw error;
      }
      const deptIds = [...new Set((acts || []).map((a: any) => a.department_id))];
      const { data: depts } = deptIds.length ? await admin.from('departments').select('id, name, color, icon').in('id', deptIds) : { data: [] };
      const dmap = new Map((depts || []).map((d: any) => [d.id, d]));
      const names = await namesFor(admin, (acts || []).map((a: any) => a.created_by));
      activities = (acts || []).filter((a: any) => a.created_by !== me || String(role).toUpperCase() === 'SUPER_ADMIN').map((a: any) => ({
        ...shapeActivity(a, names, true),
        department: { id: a.department_id, name: (dmap.get(a.department_id) as any)?.name || 'Department', color: (dmap.get(a.department_id) as any)?.color || '#0f3d2c', icon: (dmap.get(a.department_id) as any)?.icon || 'Users' },
      }));
    }
    const approvedActions = ['activity.approved', 'report.reviewed', 'requisition.head_approved', 'requisition.finance_approved', 'requisition.pastor_approved'];
    const returnedActions = ['activity.rejected', 'report.returned', 'requisition.rejected'];
    const parts = new Intl.DateTimeFormat('en', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
    const month = ['year', 'month'].map((part) => parts.find((p) => p.type === part)?.value).join('-');
    const monthStart = new Date(`${month}-01T00:00:00+03:00`).toISOString();
    const countDecisions = (actions: string[]) => admin.from('department_audit')
      .select('id', { count: 'exact', head: true }).eq('actor_id', me).in('action', actions).gte('created_at', monthStart);
    const [approved, returned, recent] = await Promise.all([
      countDecisions(approvedActions),
      countDecisions(returnedActions),
      admin.from('department_audit').select('id, action, details, created_at').eq('actor_id', me)
        .in('action', [...approvedActions, ...returnedActions]).order('created_at', { ascending: false }).limit(12),
    ]);
    const history = approved.error || returned.error || recent.error ? null : {
      approved: approved.count ?? 0,
      returned: returned.count ?? 0,
      recent: (recent.data || []).map((entry: any) => ({
        id: entry.id,
        title: typeof entry.details?.title === 'string' ? entry.details.title : 'Department request',
        outcome: returnedActions.includes(entry.action) ? 'returned' : 'approved',
        createdAt: entry.created_at,
      })),
    };
    return res.status(200).json({
      ok: true,
      me: church,
      roles: { oversight: church.isOversight, finance: financeOfficer, head: queues.isHead },
      phase3Ready: queues.phase3Ready,
      history,
      activities,
      requisitions: queues.requisitions,
      reports: queues.reports,
    });
  }

  if (!id) {
    const { data: depts, error } = await admin.from('departments').select(DEPT_COLS).order('sort_order').order('name');
    if (error) {
      if (isMissingTable(error)) return res.status(503).json({ ok: false, setupNeeded: true, error: SETUP_MSG });
      throw error;
    }
    const { data: rows } = await admin.from('department_members').select('department_id, user_id, dept_role');
    const all = rows || [];
    const heads = all.filter((r: any) => r.dept_role === 'HEAD');
    const names = await namesFor(admin, heads.map((h: any) => h.user_id));
    const list = (depts || [])
      .filter((d: any) => d.is_active !== false || church.isStructureAdmin)
      .map((d: any) => {
        const mine = all.find((r: any) => r.department_id === d.id && r.user_id === me);
        const head = heads.find((h: any) => h.department_id === d.id);
        return {
          ...shapeDept(d),
          memberCount: all.filter((r: any) => r.department_id === d.id).length,
          head: head ? { userId: head.user_id, name: names.get(head.user_id)?.name || 'Member' } : null,
          myRole: (mine?.dept_role as DeptRole) || null,
        };
      });
    let pendingApprovals = 0;
    if (church.isOversight) {
      const { count } = await admin.from('department_activities').select('id', { count: 'exact', head: true }).eq('status', 'PENDING');
      pendingApprovals = count || 0;
    }
    const financeOfficer = await isFinanceOfficer(admin, me, role);
    const queues = await loadQueues(admin, { me, church, financeOfficer });
    pendingApprovals += queues.requisitions.length + queues.reports.length;
    const showApprovals = church.isOversight || financeOfficer || queues.isHead;
    return res.status(200).json({ ok: true, me: { ...church, isFinanceOfficer: financeOfficer }, departments: list, pendingApprovals, showApprovals });
  }

  if (!UUID.test(id)) return res.status(400).json({ ok: false, error: 'Unknown department.' });
  const { data: d, error } = await admin.from('departments').select(DEPT_COLS).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!d || (d.is_active === false && !church.isStructureAdmin)) return res.status(404).json({ ok: false, error: 'Department not found.' });

  // Dec 4 2026: this department's own rights, custom roles, and who holds them.
  const members = await loadMemberRows(admin, id);
  const customRoles = await loadCustomRoles(admin, id);
  const roleById = new Map((customRoles || []).map((r) => [r.id, r]));
  const deptMatrix = await loadMatrix(admin, id);
  const myRow = members.find((m: any) => m.user_id === me);
  const myRole = effectiveDepartmentRole(myRow);
  const canSetActingHead = d.is_active !== false &&
    (myRow?.dept_role === 'HEAD' || church.isStructureAdmin || Boolean(church.isFullRights));
  const actingHead = members.find((member) => member.dept_role === 'ASSISTANT_HEAD' && effectiveDepartmentRole(member) === 'HEAD');
  const myCustom = myRow?.custom_role_id ? roleById.get(myRow.custom_role_id) : undefined;
  const perms = departmentPermissions(church, myRole, deptMatrix, myCustom?.permissions);
  // Dec 4 2026: admins, and this department's own Head, manage its roles & rights in Settings.
  const managesRoles = church.isStructureAdmin || Boolean(church.isFullRights) || myRole === 'HEAD';

  // Dec 4 2026: people search for "Add people". The chat member picker only answers chat admins,
  // so Heads got nothing back; this answers anyone who can manage this department's members.
  if (view === 'people') {
    if (!perms['members.manage']) return res.status(403).json({ ok: false, error: 'You cannot add people to this department.' });
    const term = String(Array.isArray(q.q) ? q.q[0] : q.q || '');
    const people = await searchDepartmentPeople(admin, term);
    return res.status(200).json({ ok: true, people });
  }

  const names = await namesFor(admin, members.map((m: any) => m.user_id));
  const order = (r: string) => DEPT_ROLES.indexOf(r as DeptRole);
  const shaped = members
    .map((m: any) => ({
      userId: m.user_id,
      name: names.get(m.user_id)?.name || 'Member',
      deptRole: m.dept_role as DeptRole,
      title: m.title || null,
      joinedAt: m.joined_at,
      customRoleId: m.custom_role_id && roleById.has(m.custom_role_id) ? m.custom_role_id : null,
      customRoleLabel: m.custom_role_id ? roleById.get(m.custom_role_id)?.label || null : null,
    }))
    .sort((a: any, b: any) => order(a.deptRole) - order(b.deptRole) || a.name.localeCompare(b.name));

  let auditRows: any[] = [];
  if (perms['audit.view']) {
    const { data: a } = await admin
      .from('department_audit')
      .select('id, actor_id, action, details, created_at')
      .eq('department_id', id)
      .order('created_at', { ascending: false })
      .limit(50);
    const actorNames = await namesFor(admin, (a || []).map((r: any) => r.actor_id));
    auditRows = (a || []).map((r: any) => ({
      id: r.id,
      actor: actorNames.get(r.actor_id)?.name || 'Someone',
      action: r.action,
      details: r.details || {},
      at: r.created_at,
    }));
  }

  // Phase 2: activities and announcements (tolerate the tables not existing yet).
  let activities: any[] | null = null;
  let announcements: any[] | null = null;
  let phase2Ready = true;
  const statuses = visibleActivityStatuses(perms, church, Boolean(myRole));
  if (statuses) {
    let { data: acts, error: actErr } = await admin.from('department_activities').select(`${ACT_COLS}, visible_to_church`).eq('department_id', id).in('status', statuses).order('starts_at', { ascending: false }).limit(150);
    if (isActivityVisibilityMissing(actErr)) {
      ({ data: acts, error: actErr } = await admin.from('department_activities').select(ACT_COLS).eq('department_id', id).in('status', statuses).order('starts_at', { ascending: false }).limit(150));
    }
    if (actErr) phase2Ready = false;
    else {
      const actNames = await namesFor(admin, (acts || []).flatMap((a: any) => [a.created_by, a.decided_by]));
      activities = (acts || []).map((a: any) => shapeActivity(a, actNames, perms['finance.view']));
    }
  }
  let publishedActivities: any[] = [];
  if (!statuses) {
    const { data: published, error: publishedError } = await admin.from('department_activities')
      .select('id, title, description, location, starts_at, ends_at')
      .eq('department_id', id).eq('status', 'APPROVED').eq('visible_to_church', true)
      .gte('starts_at', new Date().toISOString()).order('starts_at').limit(100);
    if (publishedError && !isMissingTable(publishedError) && !isActivityVisibilityMissing(publishedError)) throw publishedError;
    publishedActivities = (published || []).map((item: any) => ({
      id: item.id, title: item.title, description: item.description, location: item.location,
      startsAt: item.starts_at, endsAt: item.ends_at,
    }));
  }
  if (myRole || church.isOversight || church.isStructureAdmin) {
    const { data: ann, error: annErr } = await admin.from('department_announcements').select('*').eq('department_id', id).order('created_at', { ascending: false }).limit(50);
    if (annErr) phase2Ready = false;
    else {
      const annNames = await namesFor(admin, (ann || []).map((a: any) => a.created_by));
      // "Who gets to see": leaders-only announcements show to the department's leaders (and church oversight).
      const seesLeaderPosts = LEADER_ROLES.has(String(myRole || '')) || church.isOversight || church.isStructureAdmin;
      announcements = (ann || [])
        .filter((a: any) => a.audience !== 'leaders' || seesLeaderPosts || a.created_by === me)
        .map((a: any) => ({ id: a.id, title: a.title, body: a.body || '', pinned: a.pinned === true, isPublic: Boolean(a.public_announcement_id), audience: a.public_announcement_id ? 'public' : a.audience === 'leaders' ? 'leaders' : 'department', createdBy: a.created_by, createdByName: annNames.get(a.created_by)?.name || 'Someone', createdAt: a.created_at, linkUrl: a.link_url || null, linkLabel: a.link_label || null }));
    }
  }

  const canSchedule = perms['members.manage'] && perms['activities.plan'] && perms['members.view'];
  const assignments = (canSchedule || myRole) && d.is_active !== false
    ? await loadAssignments(admin, id, me, canSchedule)
    : null;
  // Team rota: every member sees the whole rota (who serves when); leaders manage it.
  const shifts = (canSchedule || myRole) && d.is_active !== false ? await loadShifts(admin, id) : null;

  const joins = d.is_active !== false && (!myRole || perms['members.manage'])
    ? await loadJoinRequests(admin, id, me, perms['members.manage'], members.map((row) => row.user_id))
    : null;
  const churchMatrixCache = managesRoles ? { m: await loadMatrix(admin) } : null;
  const financeOfficer = await isFinanceOfficer(admin, me, role);
  const phase3 = await loadPhase3(admin, { departmentId: id, me, perms, church, myRole, financeOfficer });
  if (financeOfficer) perms['finance.view'] = true;

  let kaLink: { channelId: string | null; rooms: { id: string; name: string }[] } | null = null;
  if (church.isStructureAdmin) {
    const { data: links, error } = await admin.from('departments').select('id, ka_link_channel_id');
    if (!error) {
      const { data: rooms, error: roomError } = await admin.from('chat_channels')
        .select('id, name, visibility, type, ministry_id, event_id, is_announcement').order('name');
      if (roomError) throw roomError;
      const assignedElsewhere = new Set((links || []).filter((link: any) => link.id !== id)
        .map((link: any) => link.ka_link_channel_id));
      kaLink = {
        channelId: (links || []).find((link: any) => link.id === id)?.ka_link_channel_id || null,
        rooms: (rooms || []).filter((room: any) => isDepartmentKaLinkRoom(room) && !assignedElsewhere.has(room.id))
          .map(({ id, name }: any) => ({ id, name })),
      };
    }
  }

  // Dec 11 2026: ministry-based Ka Link. Members see their room; the Head / Assistant Head
  // (and church leadership) create it, start calls and invite the department's members.
  const leadsKaLink = d.is_active !== false &&
    (myRole === 'HEAD' || myRole === 'ASSISTANT_HEAD' || church.isStructureAdmin || isMinistryOversightRole(role));
  let kaLinkRoom: { channelId: string; name: string } | null = null;
  if (myRole || leadsKaLink || church.isOversight) {
    const { data: link } = await admin.from('departments').select('ka_link_channel_id').eq('id', id).maybeSingle();
    if (link?.ka_link_channel_id) {
      const { data: room } = await admin.from('chat_channels').select('id, name').eq('id', link.ka_link_channel_id).maybeSingle();
      if (room) kaLinkRoom = { channelId: room.id, name: room.name || d.name };
    }
  }
  const canInviteToKaLink = leadsKaLink && Boolean(kaLinkRoom);
  const canCreateKaLinkRoom = leadsKaLink && !kaLinkRoom;
  const sidebar = await loadSidebar(admin, id, {
    canEdit: perms['profile.edit'],
    isMember: Boolean(myRole),
    isLeader: (myRole !== null && LEADER_ROLES.has(myRole)) || church.isOversight || church.isStructureAdmin || Boolean(church.isFullRights),
  });
  const wsViewer = workspaceViewer(church, myRole, perms, d.is_active !== false);
  const workspace = await loadWorkspace(admin, id, wsViewer, sidebar.raw);
  // People outside the department get the Discovery page instead; they are not sent workspace cards.
  const insider = Boolean(myRole) || wsViewer.canCustomize || church.isOversight || church.isStructureAdmin || Boolean(church.isFullRights);
  if (!insider) workspace.config = { ...workspace.config, sections: [] };
  // Dec 12 2026: the Ministry Discovery page (what members who have not joined see).
  const discovery = await loadDiscovery(admin, id, wsViewer.canCustomize,
    shaped.filter((m: any) => m.deptRole !== 'MEMBER').map((m: any) => ({ userId: m.userId, name: m.name, deptRole: m.deptRole, title: m.title ?? null })));
  const { raw: _sidebarRaw, ...sidebarOut } = sidebar as typeof sidebar & { raw?: unknown };
  return res.status(200).json({
    ok: true,
    ...phase3,
    sidebar: sidebarOut,
    workspace,
    discovery,
    canInviteToKaLink,
    canCreateKaLinkRoom,
    actingHead: d.is_active !== false && actingHead
      ? { userId: actingHead.user_id, name: names.get(actingHead.user_id)?.name || 'Assistant Head', endsAt: actingHead.acting_head_until }
      : null,
    canSetActingHead,
    // Dec 11: events with an RSVP page, for the "RSVP now" button on announcements.
    canPostAllDepartments: d.is_active !== false && (await mayPostToAllDepartments(admin, me, role)),
    rsvpEvents: d.is_active !== false && (perms['communication.post'] || (await mayPostToAllDepartments(admin, me, role))) ? await upcomingRsvpEvents(admin) : [],
    kaLinkRoom,
    kaLink,
    me: { ...church, isFinanceOfficer: financeOfficer },
    me_id: me,
    phase2Ready,
    activities,
    publishedActivities,
    announcements,
    assignments,
    shifts,
    joins,
    canSchedule: canSchedule && d.is_active !== false,
    department: shapeDept(d),
    myRole,
    can: perms,
    leadership: shaped.filter((m: any) => m.deptRole !== 'MEMBER'),
    members: perms['members.view'] ? shaped : null,
    memberCount: shaped.length,
    amIMember: Boolean(myRole),
    audit: perms['audit.view'] ? auditRows : null,
    myCustomRole: myCustom ? { id: myCustom.id, label: myCustom.label } : null,
    // Dec 4: roles & rights for the Settings tab (admins), and custom role names for everyone.
    customRoles: customRoles ? customRoles.map((r) => ({ id: r.id, label: r.label, ...(managesRoles ? { permissions: r.permissions } : {}) })) : null,
    rolesSetup: managesRoles
      ? {
          ready: customRoles !== null,
          matrix: Object.fromEntries(DEPT_ROLES.map((r) => [r, [...deptMatrix[r]]])),
          churchMatrix: Object.fromEntries(DEPT_ROLES.map((r) => [r, [...churchMatrixCache!.m[r]]])),
          overrides: await loadDeptOverrides(admin, id),
        }
      : null,
  });
}

async function handlePost(req: any, res: any, admin: any, me: string, church: ReturnType<typeof churchAccess>, role: string | null) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = String(body.action || '');

  // ---- Structure (admins) ----
  if (action === 'create_ka_link_invite') {
    const { handleDepartmentKaLinkInvite } = await import('../departmentKaLinkInvites.js');
    return await handleDepartmentKaLinkInvite(admin, { action: 'create', departmentId: body.id, scope: body.scope, recipientUserId: body.recipientUserId }, me, role, res);
  }

  if (action === 'announce_all_departments') {
    // From an event ("Send sign-up to every department"): no department to open first.
    if (!(await mayPostToAllDepartments(admin, me, role))) {
      return res.status(403).json({ ok: false, error: 'Only church leadership or the Administration department can send to every department.' });
    }
    const parsed = parseAnnouncement(body);
    if ('error' in parsed) return res.status(400).json({ ok: false, error: parsed.error });
    let button: { url: string; label: string } | null = null;
    if (UUID.test(String(body.rsvpEventId || ''))) {
      const { data: ev } = await admin.from('events').select('id, rsvp_enabled').eq('id', String(body.rsvpEventId)).maybeSingle();
      if (!ev || ev.rsvp_enabled !== true) return res.status(400).json({ ok: false, error: 'That event doesn’t have a sign-up page.' });
      button = { url: rsvpLinkFor(canaanOrigin(), ev.id), label: String(body.linkLabel || '').trim().slice(0, 40) || 'Sign up' };
    }
    const out = await postToEveryDepartment(admin, me, parsed.value, button, body.audience === 'all_leaders');
    if ('error' in out) return res.status(out.status).json({ ok: false, setupNeeded: out.status === 503, error: out.error });
    return res.status(200).json({ ok: true, ...out });
  }

  if (action === 'create_ka_link_room') {
    // The department's own private Ka Link room: only its members (plus leadership) get in.
    const id = String(body.id || body.departmentId || '');
    if (!UUID.test(id)) return res.status(400).json({ ok: false, error: 'Choose a department.' });
    const { data: dept, error: deptError } = await admin.from('departments')
      .select('id, name, slug, is_active, ka_link_channel_id').eq('id', id).maybeSingle();
    if (deptError) throw deptError;
    if (!dept || dept.is_active === false) return res.status(404).json({ ok: false, error: 'Department not found.' });
    const { data: mine } = await admin.from('department_members').select('dept_role')
      .eq('department_id', id).eq('user_id', me).maybeSingle();
    const lead = mine?.dept_role === 'HEAD' || mine?.dept_role === 'ASSISTANT_HEAD';
    if (!lead && !church.isStructureAdmin && !isMinistryOversightRole(role)) {
      return res.status(403).json({ ok: false, error: 'Only the Head, Assistant Head or an admin can create the Ka Link room.' });
    }
    if (dept.ka_link_channel_id) return res.status(409).json({ ok: false, error: 'This department already has a Ka Link room.' });
    const { data: room, error: roomError } = await admin.from('chat_channels').insert({
      name: dept.name,
      description: `${dept.name} — for members of this department`,
      slug: `dept-${slugifyChannelName(dept.slug || dept.name)}`.slice(0, 80),
      created_by: me,
      type: 'private',
      visibility: 'ministry',
      ministry_id: null,
    }).select('id').single();
    if (roomError) throw roomError;
    const { data: linked, error: linkError } = await admin.from('departments')
      .update({ ka_link_channel_id: room.id, updated_by: me, updated_at: new Date().toISOString() })
      .eq('id', id).is('ka_link_channel_id', null).select('id').maybeSingle();
    if (linkError || !linked) {
      await admin.from('chat_channels').delete().eq('id', room.id);
      if (linkError) throw linkError;
      return res.status(409).json({ ok: false, error: 'This department already has a Ka Link room.' });
    }
    await audit(admin, id, me, 'department.ka_link_room_created', { channelId: room.id });
    return res.status(200).json({ ok: true, id: room.id });
  }

  if (action === 'set_ka_link_room') {
    if (!church.isStructureAdmin) return res.status(403).json({ ok: false, error: 'Only admins can link Ka Link rooms.' });
    const id = String(body.id || body.departmentId || '');
    const channelId = body.channelId;
    if (!UUID.test(id) || (channelId !== null && (typeof channelId !== 'string' || !UUID.test(channelId)))) {
      return res.status(400).json({ ok: false, error: 'Choose a department and a ministry room.' });
    }
    if (channelId) {
      const { data: room, error } = await admin.from('chat_channels')
        .select('id, name, visibility, type, ministry_id, event_id, is_announcement').eq('id', channelId).maybeSingle();
      if (error) throw error;
      if (!room || !isDepartmentKaLinkRoom(room)) {
        return res.status(400).json({ ok: false, error: 'Choose a Ka Link ministry room.' });
      }
    }
    const { data, error } = await admin.from('departments')
      .update({ ka_link_channel_id: channelId, updated_by: me, updated_at: new Date().toISOString() })
      .eq('id', id).select('id').maybeSingle();
    if (error?.code === '23505') return res.status(409).json({ ok: false, error: 'This room is linked to another department.' });
    if (error) throw error;
    if (!data) return res.status(404).json({ ok: false, error: 'Department not found.' });
    await audit(admin, id, me, 'department.ka_link_room_changed', { channelId });
    return res.status(200).json({ ok: true });
  }

  if (action === 'create') {
    if (!church.isStructureAdmin) return res.status(403).json({ ok: false, error: 'Only admins create departments.' });
    const name = String(body.name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 80) return res.status(400).json({ ok: false, error: 'Give the department a name (2–80 characters).' });
    const slug = slugify(name);
    if (slug.length < 2) return res.status(400).json({ ok: false, error: 'Use letters or numbers in the name.' });
    const mission = String(body.mission || '').trim().slice(0, 600);
    const { data, error } = await admin
      .from('departments')
      .insert({ slug, name, mission, created_by: me, updated_by: me })
      .select('id')
      .single();
    if (error) {
      if (String(error.code) === '23505') return res.status(409).json({ ok: false, error: 'A department with that name already exists.' });
      throw error;
    }
    await audit(admin, data.id, me, 'department.created', { name });
    return res.status(200).json({ ok: true, id: data.id });
  }

  if (action === 'set_permission') {
    if (!church.isStructureAdmin) return res.status(403).json({ ok: false, error: 'Only admins change department permissions.' });
    const { deptRole, permission, allowed } = body;
    if (!isDeptRole(deptRole) || !isDeptPermission(permission) || typeof allowed !== 'boolean')
      return res.status(400).json({ ok: false, error: 'Choose a role and a permission.' });
    if (deptRole === 'HEAD') return res.status(400).json({ ok: false, error: 'The Head always has every permission in their department.' });
    const { error } = await admin
      .from('department_role_permissions')
      .upsert({ dept_role: deptRole, permission, allowed, updated_by: me, updated_at: new Date().toISOString() });
    if (error) throw error;
    await audit(admin, null, me, 'permission.changed', { deptRole, permission, allowed });
    return res.status(200).json({ ok: true });
  }

  // ---- Everything below acts on one department ----
  const id = String(body.id || '');
  if (!UUID.test(id)) return res.status(400).json({ ok: false, error: 'Unknown department.' });
  const { data: dept, error: deptErr } = await admin.from('departments').select('id, name, is_active').eq('id', id).maybeSingle();
  if (deptErr) throw deptErr;
  if (!dept) return res.status(404).json({ ok: false, error: 'Department not found.' });
  const postMembers = await loadMemberRows(admin, id);
  const myRow = postMembers.find((m) => m.user_id === me);
  if (action === 'set_acting_head') {
    const assistantId = body.userId === null ? null : String(body.userId || '');
    const endDate = assistantId ? String(body.endDate || '') : '';
    if (assistantId && (!UUID.test(assistantId) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
      return res.status(400).json({ ok: false, error: 'Choose an Assistant Head and a valid end date.' });
    }
    if (assistantId === '') return res.status(400).json({ ok: false, error: 'Choose an Assistant Head.' });
    const endsAt = assistantId ? endDate + 'T23:59:59.999+03:00' : null;
    const { data: result, error } = await admin.rpc('set_department_acting_head', {
      p_department_id: id,
      p_actor_id: me,
      p_is_admin: church.isStructureAdmin || Boolean(church.isFullRights),
      p_assistant_id: assistantId,
      p_until: endsAt,
    });
    if (error?.code === 'PGRST202' || error?.code === '42883') {
      return res.status(503).json({ ok: false, error: 'The Acting Head database update is required.' });
    }
    if (error?.code === '22007' || error?.code === '22008' || result === 'invalid_end') {
      return res.status(400).json({ ok: false, error: 'Choose an end date of today or later in Uganda.' });
    }
    if (error) throw error;
    if (result === 'forbidden') return res.status(403).json({ ok: false, error: 'Only the permanent Head or a department administrator can change this assignment.' });
    if (result === 'inactive') return res.status(400).json({ ok: false, error: 'This department is archived.' });
    if (result === 'invalid_assistant') return res.status(400).json({ ok: false, error: 'Choose an approved Assistant Head from this department.' });
    if (result !== 'ok') throw new Error('Unexpected acting Head assignment result.');
    await audit(admin, id, me, assistantId ? 'acting_head.assigned' : 'acting_head.ended', { userId: assistantId, endsAt });
    return res.status(200).json({ ok: true });
  }

  const myRole = dept.is_active !== false ? effectiveDepartmentRole(myRow)
    : isDeptRole(myRow?.dept_role) ? myRow.dept_role : null;
  const postRoles = await loadCustomRoles(admin, id);
  const myCustomPerms = myRow?.custom_role_id ? (postRoles || []).find((r) => r.id === myRow.custom_role_id)?.permissions : undefined;
  const perms = departmentPermissions(church, myRole, await loadMatrix(admin, id), myCustomPerms);

  const assignmentResult = await handleAssignmentAction(action, {
    admin, departmentId: id, me, body, member: Boolean(myRole), active: dept.is_active !== false,
    manage: perms['members.manage'] && perms['activities.plan'] && perms['members.view'],
    memberIds: postMembers.map((row) => row.user_id),
  });
  if (assignmentResult) return res.status(assignmentResult[0]).json(assignmentResult[1]);

  const shiftResult = await handleShiftAction(action, {
    admin, departmentId: id, departmentName: dept.name, me, body, member: Boolean(myRole), active: dept.is_active !== false,
    manage: perms['members.manage'] && perms['activities.plan'] && perms['members.view'],
    memberIds: postMembers.map((row) => row.user_id),
  });
  if (shiftResult) return res.status(shiftResult[0]).json(shiftResult[1]);

  const joinResult = await handleJoinAction(action, {
    admin, departmentId: id, departmentName: dept.name, me, body, member: Boolean(myRole),
    manage: perms['members.manage'], active: dept.is_active !== false,
  });
  if (joinResult) return res.status(joinResult[0]).json(joinResult[1]);

  const rolesResult = await handleRolesAction(action, { admin, me, id, church, myRole, body, roles: postRoles, members: postMembers });
  if (rolesResult) return res.status(rolesResult[0]).json(rolesResult[1]);

  // Dec 12 2026: the Ministry Discovery page (same "Customize workspace" right).
  if (action.startsWith('discovery_')) {
    const r = await handleDiscoveryAction(action, { admin, me, id, body, canCustomize: workspaceViewer(church, myRole, perms, dept.is_active !== false).canCustomize });
    if (r) return res.status(r[0]).json(r[1]);
  }

  // Dec 12 2026: the department's workspace (layout, design, drafts, history, templates).
  if (action.startsWith('workspace_')) {
    const { data: sb } = await admin.from('departments').select('sidebar').eq('id', id).maybeSingle();
    const wsResult = await handleWorkspaceAction(action, {
      admin, me, id, body,
      viewer: workspaceViewer(church, myRole, perms, dept.is_active !== false),
      isStructureAdmin: church.isStructureAdmin || Boolean(church.isFullRights),
      sidebar: sb?.sidebar ?? null,
      active: dept.is_active !== false,
    });
    if (wsResult) return res.status(wsResult[0]).json(wsResult[1]);
  }

  // Dec 10 2026: the department arranges its own Overview sidebar.
  if (action === 'set_sidebar') {
    if (!perms['profile.edit']) return res.status(403).json({ ok: false, error: 'You cannot change this department’s sidebar.' });
    const widgets = body.widgets === null ? null : cleanSidebar(body.widgets, true);
    if (body.widgets !== null && !widgets) return res.status(400).json({ ok: false, error: 'That sidebar could not be saved. Check the widget settings (links must start with https://) and try again.' });
    const { error } = await admin.from('departments').update({ sidebar: widgets, updated_by: me, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) {
      if (isSidebarMissing(error)) return res.status(503).json({ ok: false, setupNeeded: true, error: SIDEBAR_SETUP_MSG });
      throw error;
    }
    await audit(admin, id, me, widgets ? 'department.sidebar_updated' : 'department.sidebar_reset', { widgets: widgets ? widgets.length : 0 });
    return res.status(200).json({ ok: true });
  }

  if (action === 'update') {
    if (!perms['profile.edit']) return res.status(403).json({ ok: false, error: 'You cannot edit this department.' });
    const patch: Record<string, unknown> = {};
    const changed: string[] = [];
    if (body.mission !== undefined) {
      if (typeof body.mission !== 'string' || body.mission.length > 600) return res.status(400).json({ ok: false, error: 'Mission is too long (600 characters max).' });
      patch.mission = body.mission.trim();
      changed.push('mission');
    }
    for (const [key, col] of [['coreValues', 'core_values'], ['responsibilities', 'responsibilities'], ['accountability', 'accountability']] as const) {
      if (body[key] === undefined) continue;
      const list = cleanList(body[key]);
      if (!list) return res.status(400).json({ ok: false, error: 'Keep each list to 15 items of 200 characters or less.' });
      patch[col] = list;
      changed.push(key);
    }
    // Name and colour: admins or the department's own Head (Dec 4 2026). Archiving: admins only.
    if (body.name !== undefined || body.color !== undefined || body.isActive !== undefined) {
      const structure = church.isStructureAdmin || church.isFullRights;
      if (body.isActive !== undefined && !structure) return res.status(403).json({ ok: false, error: 'Only an admin can archive or restore a department.' });
      if (!structure && myRole !== 'HEAD') return res.status(403).json({ ok: false, error: 'Only the Head or an admin can rename or recolour the department.' });
      if (body.name !== undefined) {
        const name = String(body.name).trim().replace(/\s+/g, ' ');
        if (name.length < 2 || name.length > 80) return res.status(400).json({ ok: false, error: 'Name must be 2–80 characters.' });
        patch.name = name;
        changed.push('name');
      }
      if (body.color !== undefined) {
        if (!COLOR.test(String(body.color))) return res.status(400).json({ ok: false, error: 'Choose a colour.' });
        patch.color = String(body.color);
        changed.push('color');
      }
      if (body.isActive !== undefined) {
        if (typeof body.isActive !== 'boolean') return res.status(400).json({ ok: false, error: 'Invalid status.' });
        patch.is_active = body.isActive;
        changed.push(body.isActive ? 'restored' : 'archived');
      }
    }
    if (!changed.length) return res.status(400).json({ ok: false, error: 'Nothing to save.' });
    patch.updated_by = me;
    patch.updated_at = new Date().toISOString();
    const { error } = await admin.from('departments').update(patch).eq('id', id);
    if (error) throw error;
    await audit(admin, id, me, 'department.updated', { fields: changed });
    return res.status(200).json({ ok: true });
  }

  if (action === 'set_member' || action === 'remove_member') {
    const userId = String(body.userId || '');
    if (!UUID.test(userId)) return res.status(400).json({ ok: false, error: 'Choose a person.' });
    const next: DeptRole | null = action === 'remove_member' ? null : isDeptRole(body.deptRole) ? body.deptRole : null;
    if (action === 'set_member' && !next) return res.status(400).json({ ok: false, error: 'Choose a role.' });
    const { data: target } = await admin
      .from('department_members')
      .select('dept_role')
      .eq('department_id', id)
      .eq('user_id', userId)
      .maybeSingle();
    const current = (isDeptRole(target?.dept_role) ? target.dept_role : null) as DeptRole | null;
    const decision = canAssignRole({ church, perms, actorId: me, targetId: userId, targetCurrentRole: current, next, actorRole: myRole });
    if ('reason' in decision) return res.status(403).json({ ok: false, error: decision.reason });

    if (!next) {
      if (!current) return res.status(404).json({ ok: false, error: 'That person is not in this department.' });
      const { error } = await admin.from('department_members').delete().eq('department_id', id).eq('user_id', userId);
      if (error) throw error;
      await audit(admin, id, me, 'member.removed', { userId, previousRole: current });
      return res.status(200).json({ ok: true });
    }

    const { data: person } = await admin.from('users').select('id, role').eq('id', userId).maybeSingle();
    if (!person || isBlockedRole(person.role)) return res.status(400).json({ ok: false, error: 'That account cannot join a department yet.' });
    const title = body.title == null ? null : String(body.title).trim().slice(0, 60) || null;

    // One Head per department: an admin naming a new Head moves the old Head to Assistant Head.
    if (next === 'HEAD') {
      const { data: oldHeads } = await admin
        .from('department_members')
        .select('user_id')
        .eq('department_id', id)
        .eq('dept_role', 'HEAD')
        .neq('user_id', userId);
      for (const h of oldHeads || []) {
        await admin.from('department_members').update({ dept_role: 'ASSISTANT_HEAD', updated_at: new Date().toISOString() }).eq('department_id', id).eq('user_id', h.user_id);
        await audit(admin, id, me, 'member.role_changed', { userId: h.user_id, from: 'HEAD', to: 'ASSISTANT_HEAD', reason: 'new head named' });
      }
    }
    const { error } = await admin.from('department_members').upsert({
      department_id: id,
      user_id: userId,
      dept_role: next,
      title,
      added_by: me,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    await audit(admin, id, me, current ? 'member.role_changed' : 'member.added', { userId, from: current, to: next, title });
    return res.status(200).json({ ok: true });
  }

  // ---- Phase 2: activities ----
  const link = (tab: string) => `/departments/${id}?tab=${tab}`;
  if (action === 'activity_create') {
    if (!perms['activities.plan']) return res.status(403).json({ ok: false, error: 'You cannot plan activities in this department.' });
    if (dept.is_active === false) return res.status(400).json({ ok: false, error: 'This department is archived.' });
    const parsed = parseActivityInput(body, { mayBudget: perms['finance.view'] || perms['requisitions.create'] });
    if ('error' in parsed) return res.status(400).json({ ok: false, error: parsed.error });
    const v = parsed.value;
    const { data: created, error } = await admin
      .from('department_activities')
      .insert({ department_id: id, title: v.title, description: v.description, location: v.location, starts_at: v.startsAt, ends_at: v.endsAt, budget_ugx: v.budgetUgx, status: 'PENDING', created_by: me, ...(body.visibleToChurch === true ? { visible_to_church: true } : {}) })
      .select('id')
      .single();
    if (error) {
      if (isActivityVisibilityMissing(error)) return res.status(503).json({ ok: false, error: 'Church-wide activity publishing is awaiting setup.' });
      if (isMissingTable(error)) return res.status(503).json({ ok: false, setupNeeded: true, error: PHASE2_MSG });
      throw error;
    }
    await audit(admin, id, me, 'activity.submitted', { activityId: created.id, title: v.title });
    await notifyMany(admin, await oversightIds(admin), me, {
      title: `Approval needed: ${v.title}`,
      body: `${dept.name} · ${formatKampala(v.startsAt)}`,
      link: '/departments/approvals',
      sourceId: created.id,
    });
    return res.status(200).json({ ok: true, id: created.id });
  }

  if (action.startsWith('activity_')) {
    const activityId = String(body.activityId || '');
    if (!UUID.test(activityId)) return res.status(400).json({ ok: false, error: 'Unknown activity.' });
    const { data: act, error: actErr } = await admin.from('department_activities').select('id, department_id, title, status, created_by, starts_at').eq('id', activityId).eq('department_id', id).maybeSingle();
    if (actErr) {
      if (isMissingTable(actErr)) return res.status(503).json({ ok: false, setupNeeded: true, error: PHASE2_MSG });
      throw actErr;
    }
    if (!act) return res.status(404).json({ ok: false, error: 'Activity not found.' });
    const activity = act as ActivityRow;
    const now = new Date().toISOString();

    if (action === 'activity_decide') {
      const decision = String(body.decision || '');
      if (decision !== 'APPROVED' && decision !== 'REJECTED') return res.status(400).json({ ok: false, error: 'Approve or send back.' });
      const role = (await admin.from('users').select('role').eq('id', me).maybeSingle())?.data?.role;
      const check = canDecide({ church, role, actorId: me, activity });
      if ('reason' in check) return res.status(403).json({ ok: false, error: check.reason });
      const note = String(body.note || '').trim().slice(0, 500);
      if (decision === 'REJECTED' && note.length < 3) return res.status(400).json({ ok: false, error: 'Say what needs to change so the department can fix it.' });
      const { error } = await admin.from('department_activities').update({ status: decision, decided_by: me, decided_at: now, decision_note: note || null, updated_at: now }).eq('id', activityId).eq('status', 'PENDING');
      if (error) throw error;
      await audit(admin, id, me, decision === 'APPROVED' ? 'activity.approved' : 'activity.rejected', { activityId, title: activity.title, note: note || undefined });
      const leaders = await deptMemberIds(admin, id, ['HEAD', 'ASSISTANT_HEAD']);
      if (decision === 'APPROVED') {
        await notifyMany(admin, [activity.created_by || '', ...leaders], me, { title: `Approved: ${activity.title}`, body: note || `${dept.name} · ${formatKampala(activity.starts_at)}`, link: link('activities'), sourceId: activityId });
        const everyone = (await deptMemberIds(admin, id)).filter((u) => u !== activity.created_by && !leaders.includes(u));
        await notifyMany(admin, everyone, me, { title: `${dept.name}: ${activity.title}`, body: formatKampala(activity.starts_at), link: link('activities'), sourceId: activityId });
      } else {
        await notifyMany(admin, [activity.created_by || '', ...leaders], me, { title: `Changes needed: ${activity.title}`, body: note, link: link('activities'), sourceId: activityId });
      }
      return res.status(200).json({ ok: true });
    }

    if (action === 'activity_update') {
      if (!canEditActivity({ perms, church, actorId: me, activity })) return res.status(403).json({ ok: false, error: 'This activity can no longer be edited.' });
      const parsed = parseActivityInput(body, { mayBudget: perms['finance.view'] || perms['requisitions.create'] });
      if ('error' in parsed) return res.status(400).json({ ok: false, error: parsed.error });
      const v = parsed.value;
      const patch: Record<string, unknown> = { title: v.title, description: v.description, location: v.location, starts_at: v.startsAt, ends_at: v.endsAt, status: 'PENDING', decided_by: null, decided_at: null, decision_note: null, updated_at: now };
      if (perms['finance.view'] || perms['requisitions.create']) patch.budget_ugx = v.budgetUgx;
      if (body.visibleToChurch === true || (body.visibleToChurch === false && body.wasVisibleToChurch === true)) patch.visible_to_church = body.visibleToChurch;
      const { error } = await admin.from('department_activities').update(patch).eq('id', activityId);
      if (isActivityVisibilityMissing(error)) return res.status(503).json({ ok: false, error: 'Church-wide activity publishing is awaiting setup.' });
      if (error) throw error;
      await audit(admin, id, me, activity.status === 'REJECTED' ? 'activity.resubmitted' : 'activity.edited', { activityId, title: v.title });
      await notifyMany(admin, await oversightIds(admin), me, { title: `Approval needed: ${v.title}`, body: `${dept.name} · ${formatKampala(v.startsAt)}${activity.status === 'REJECTED' ? ' · resubmitted' : ' · updated'}`, link: '/departments/approvals', sourceId: activityId });
      return res.status(200).json({ ok: true });
    }

    if (action === 'activity_cancel') {
      if (!canCancelActivity({ perms, church, actorId: me, activity })) return res.status(403).json({ ok: false, error: 'You cannot cancel this activity.' });
      const reason = String(body.note || '').trim().slice(0, 500);
      const { error } = await admin.from('department_activities').update({ status: 'CANCELLED', decision_note: reason || null, updated_at: now }).eq('id', activityId);
      if (error) throw error;
      await audit(admin, id, me, 'activity.cancelled', { activityId, title: activity.title, note: reason || undefined });
      if (activity.status === 'APPROVED') {
        await notifyMany(admin, await deptMemberIds(admin, id), me, { title: `Cancelled: ${activity.title}`, body: reason || `${dept.name} · ${formatKampala(activity.starts_at)}`, link: link('activities'), sourceId: activityId });
      }
      return res.status(200).json({ ok: true });
    }

    // Dec 4 2026: remove an activity entered by mistake. Only ones not (yet) happening:
    // pending, sent back or cancelled. Approved/done ones stay as history (cancel first).
    if (action === 'activity_delete') {
      const mayDelete = church.isStructureAdmin || church.isFullRights || church.isOversight || myRole === 'HEAD';
      if (!mayDelete) return res.status(403).json({ ok: false, error: 'Only the Head or an admin can delete activities.' });
      if (!['PENDING', 'REJECTED', 'CANCELLED'].includes(activity.status)) return res.status(400).json({ ok: false, error: 'Approved or done activities stay as history. Cancel it first, then delete.' });
      const { data: linked } = await admin.from('department_requisitions').select('id, status').eq('activity_id', activityId);
      if ((linked || []).some((r: any) => r.status !== 'CANCELLED' && r.status !== 'REJECTED')) return res.status(400).json({ ok: false, error: 'This activity has a money request linked to it. Cancel the request first.' });
      const { error } = await admin.from('department_activities').delete().eq('id', activityId).eq('department_id', id);
      if (error) throw error;
      await audit(admin, id, me, 'activity.deleted', { activityId, title: activity.title, status: activity.status });
      return res.status(200).json({ ok: true });
    }

    if (action === 'activity_complete') {
      if (!canCompleteActivity({ perms, church, activity })) return res.status(403).json({ ok: false, error: 'Only approved activities that have started can be marked done.' });
      const note = String(body.note || '').trim().slice(0, 1000);
      const { error } = await admin.from('department_activities').update({ status: 'COMPLETED', completion_note: note || null, updated_at: now }).eq('id', activityId);
      if (error) throw error;
      await audit(admin, id, me, 'activity.completed', { activityId, title: activity.title });
      return res.status(200).json({ ok: true });
    }
  }

  // ---- Phase 2: announcements ----
  if (action === 'announcement_post') {
    // Dec 11: every department at once (everyone, or every department's leaders).
    const everyDept = body.audience === 'all_departments' || body.audience === 'all_leaders';
    if (everyDept && !(await mayPostToAllDepartments(admin, me, role))) {
      return res.status(403).json({ ok: false, error: 'Only church leadership or the Administration department can send to every department.' });
    }
    if (!everyDept && !perms['communication.post']) return res.status(403).json({ ok: false, error: 'You cannot post announcements in this department.' });
    const isPublic = body.audience === 'public';
    const leadersOnly = body.audience === 'leaders';
    if (isPublic && myRole !== 'HEAD' && !church.isFullRights) {
      return res.status(403).json({ ok: false, error: 'Only the department Head or a Super Admin can post publicly.' });
    }
    if (isPublic && dept.is_active === false) return res.status(400).json({ ok: false, error: 'This department is archived.' });
    const parsed = parseAnnouncement(body);
    if ('error' in parsed) return res.status(400).json({ ok: false, error: parsed.error });
    const v = parsed.value;
    // Optional button: an event's RSVP page, or any link with its own label.
    let button: { url: string; label: string } | null = null;
    if (UUID.test(String(body.rsvpEventId || ''))) {
      const { data: ev } = await admin.from('events').select('id, rsvp_enabled').eq('id', String(body.rsvpEventId)).maybeSingle();
      if (!ev || ev.rsvp_enabled !== true) return res.status(400).json({ ok: false, error: 'That event doesn’t have an RSVP page.' });
      button = { url: rsvpLinkFor(canaanOrigin(), ev.id), label: String(body.linkLabel || '').trim().slice(0, 40) || RSVP_LINK_LABEL };
    } else {
      const cleaned = cleanAnnouncementLink(body.linkUrl, body.linkLabel, { canaanOrigin: canaanOrigin() });
      if (!cleaned.ok) return res.status(400).json({ ok: false, error: (cleaned as { error: string }).error });
      button = (cleaned as { value: { url: string; label: string } | null }).value;
    }
    const row: Record<string, unknown> = {
      department_id: id, title: v.title, body: v.body, pinned: v.pinned, created_by: me,
      ...(isPublic ? { public_announcement_id: randomUUID() } : {}),
      ...(button ? { link_url: button.url, link_label: button.label } : {}),
      ...(leadersOnly ? { audience: 'leaders' } : {}),
    };
    if (everyDept) {
      const out = await postToEveryDepartment(admin, me, v, button, body.audience === 'all_leaders');
      if ('error' in out) return res.status(out.status).json({ ok: false, setupNeeded: out.status === 503, error: out.error });
      await audit(admin, id, me, 'announcement.posted', { title: v.title, audience: body.audience, departments: out.departments });
      return res.status(200).json({ ok: true, ...out });
    }
    let { data: created, error } = await admin.from('department_announcements').insert(row).select('id').single();
    if (error && leadersOnly && ['42703', 'PGRST204'].includes(error.code) && /audience/.test(error.message)) {
      return res.status(503).json({ ok: false, setupNeeded: true, error: 'Leaders-only announcements need a one-time database update (supabase/migrations/department_announcement_audience.sql).' });
    }
    if (error && button && ['42703', 'PGRST204'].includes(error.code) && /link_(url|label)/.test(error.message)) {
      return res.status(503).json({ ok: false, setupNeeded: true, error: 'Buttons on announcements need a one-time database update (supabase/migrations/announcement_links.sql).' });
    }
    if (error) {
      if (isMissingTable(error)) return res.status(503).json({ ok: false, setupNeeded: true, error: PHASE2_MSG });
      if (isPublic && ['42703', 'PGRST204'].includes(error.code) && error.message.includes('public_announcement_id')) {
        return res.status(503).json({ ok: false, setupNeeded: true, error: 'Public announcements need the database update before they can be posted.' });
      }
      throw error;
    }
    await audit(admin, id, me, 'announcement.posted', { announcementId: created.id, title: v.title, audience: isPublic ? 'public' : leadersOnly ? 'leaders' : 'department' });
    await notifyMany(admin, await deptMemberIds(admin, id, leadersOnly ? [...LEADER_ROLES] : undefined), me, { title: `${dept.name}: ${v.title}`, body: v.body.slice(0, 160), link: link('communication'), sourceId: created.id });
    return res.status(200).json({ ok: true, id: created.id });
  }

  if (action === 'announcement_delete' || action === 'announcement_pin') {
    const annId = String(body.announcementId || '');
    if (!UUID.test(annId)) return res.status(400).json({ ok: false, error: 'Unknown announcement.' });
    const { data: ann } = await admin.from('department_announcements').select('id, title, created_by, pinned').eq('id', annId).eq('department_id', id).maybeSingle();
    if (!ann) return res.status(404).json({ ok: false, error: 'Announcement not found.' });
    const mayModerate = perms['members.manage'] || church.isOversight || church.isStructureAdmin;
    if (action === 'announcement_pin') {
      if (!mayModerate && !(perms['communication.post'] && ann.created_by === me)) return res.status(403).json({ ok: false, error: 'You cannot pin this announcement.' });
      const { error } = await admin.from('department_announcements').update({ pinned: !ann.pinned }).eq('id', annId);
      if (error) throw error;
      await audit(admin, id, me, ann.pinned ? 'announcement.unpinned' : 'announcement.pinned', { announcementId: annId, title: ann.title });
      return res.status(200).json({ ok: true });
    }
    if (!mayModerate && ann.created_by !== me) return res.status(403).json({ ok: false, error: 'You cannot delete this announcement.' });
    const { error } = await admin.from('department_announcements').delete().eq('id', annId);
    if (error) throw error;
    await audit(admin, id, me, 'announcement.deleted', { announcementId: annId, title: ann.title });
    return res.status(200).json({ ok: true });
  }

  // ---- Phase 3: attendance, reports, requisitions ----
  const p3 = await handlePhase3Action(action, { admin, me, id, dept, perms, church, myRole, body, role });
  if (p3) return res.status(p3[0]).json(p3[1]);

  return res.status(400).json({ ok: false, error: 'Unknown action.' });
}

export { DEPT_PERMISSIONS };
