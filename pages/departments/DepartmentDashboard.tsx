import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Activities from './Activities';
import Announcements from './Announcements';
import Attendance from './Attendance';
import Reports from './Reports';
import Requisitions from './Requisitions';
import {
  ArrowLeft,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Check,
  History,
  LayoutDashboard,
  Loader2,
  Lock,
  Megaphone,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  DEPT_ROLES,
  DEPT_ROLE_LABELS,
  LEADER_ASSIGNABLE,
  HEAD_ASSIGNABLE,
  departmentsApi,
  describeAudit,
  searchPeople,
  type DepartmentDetail,
  type DeptRole,
} from '../../lib/departments';
import { DeptIcon } from './DeptIcon';
import { DeptNavContext, NoteCard, StatTile, TabLayout, type DeptIntent, type DeptNav, type DeptTabKey } from './TabKit';
import TeamSchedule from './TeamSchedule';
import WorkspaceEditor from './workspace/WorkspaceEditor';
import DiscoveryPage from './discovery/DiscoveryPage';
import DiscoveryEditor from './discovery/DiscoveryEditor';
import { defaultDiscovery } from '../../lib/discovery';
import { KaLinkBody } from './workspace/Widgets';
import { CustomizeMenu, DepartmentSwitcher, WorkspaceGrid, WorkspaceHero, WorkspaceTabs, orderTabs, pageBackground } from './workspace/WorkspaceView';
import { accentColor, defaultWorkspace, type WorkspaceViewer } from '../../lib/workspace';
import { RolesRights } from './RolesRights';

type Tab = 'overview' | 'members' | 'schedule' | 'activities' | 'attendance' | 'reports' | 'requisitions' | 'communication' | 'audit' | 'settings';


const ROLE_STYLE: Record<DeptRole, string> = {
  HEAD: 'bg-[#b8862f]/15 text-[#7a5c1e]',
  ASSISTANT_HEAD: 'bg-[#0f3d2c]/10 text-[#0f3d2c]',
  SECRETARY: 'bg-sky-50 text-sky-700',
  TREASURER: 'bg-emerald-50 text-emerald-700',
  MEMBER: 'bg-gray-100 text-gray-600',
};

const COLORS = ['#0f3d2c', '#5b3a8c', '#b8862f', '#1f6f5c', '#22577a', '#e07a2f', '#2f80c9', '#b03a6f', '#3d5a40', '#c0392b', '#7a5c1e', '#4a4e69'];

export default function DepartmentDashboard() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<DepartmentDetail | null>(null);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get('tab');
  const setTab = (t: Tab) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true });
  const [intent, setIntent] = useState<DeptIntent | null>(null);
  const [toast, setToast] = useState('');
  // Dec 12 2026: Customize Workspace (only for people with the "Customize workspace" right).
  const [customizing, setCustomizing] = useState<false | 'workspace' | 'discovery'>(false);

  const load = useCallback(async () => {
    try {
      setData(await departmentsApi.get(id));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setCustomizing(false); }, [id]);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2500);
  };

  const save = async (body: Record<string, unknown>, done = 'Saved') => {
    await departmentsApi.post({ id, ...body });
    await load();
    flash(done);
  };

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-6">
        <BackLink onClick={() => navigate('/departments')} />
        <div className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-6 text-amber-900">{error}</div>
      </div>
    );
  }
  if (!data || data.department.id !== id) return <div className="flex justify-center py-24 text-gray-400"><Loader2 className="animate-spin" aria-label="Loading" /></div>;

  const { department: d, can, me } = data;
  const tabs: { key: Tab; icon: React.ReactNode; show: boolean }[] = [
    { key: 'overview', icon: <LayoutDashboard size={16} />, show: true },
    { key: 'members', icon: <Users size={16} />, show: can['members.view'] },
    { key: 'schedule', icon: <CalendarDays size={16} />, show: data.department.isActive && (data.amIMember || data.canSchedule) },
    { key: 'activities', icon: <CalendarDays size={16} />, show: Boolean(data.activities) || !data.phase2Ready && (data.amIMember || me.isOversight) },
    { key: 'attendance', icon: <CalendarCheck size={16} />, show: Boolean(data.attendance || data.myAttendance) || (!data.phase3Ready && (data.amIMember || me.isOversight)) },
    { key: 'reports', icon: <BarChart3 size={16} />, show: Boolean(data.reports) || (!data.phase3Ready && (can['reports.submit'] || me.isOversight)) },
    { key: 'requisitions', icon: <Wallet size={16} />, show: Boolean(data.requisitions) || (!data.phase3Ready && can['finance.view']) },
    { key: 'communication', icon: <Megaphone size={16} />, show: Boolean(data.announcements) || !data.phase2Ready && (data.amIMember || me.isOversight || me.isStructureAdmin) },
    { key: 'audit', icon: <History size={16} />, show: can['audit.view'] },
    { key: 'settings', icon: <Settings2 size={16} />, show: me.isStructureAdmin || Boolean(me.isFullRights) || data.myRole === 'HEAD' },
  ];
  const allowed = new Map(tabs.filter((t) => t.show).map((t) => [t.key, t.icon] as const));
  // Each department names, orders and hides its own tabs; a tab someone can't open never shows.
  const workspace = data.workspace || { ready: false, isDefault: true, canCustomize: false, config: defaultWorkspace(null), version: 0, publishedAt: null, publishedByName: null };
  const visible = orderTabs(workspace.config, allowed);
  const tab = (visible.find((item) => item.key === requestedTab)?.key ?? 'overview') as Tab;
  // Dec 4: links between related things (activity ⇄ attendance ⇄ requisition ⇄ announcement).
  const navValue: DeptNav = {
    visible: new Set(visible.map((t) => t.key)),
    intent,
    open: (key, next) => {
      setIntent(next || null);
      setTab(key as Tab);
      if (!next || next.kind !== 'focus') {
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* old browsers */ }
      }
    },
    clearIntent: () => setIntent(null),
  };
  const viewer: WorkspaceViewer = {
    canCustomize: workspace.canCustomize,
    isMember: data.amIMember,
    isLeader: (data.myRole !== null && data.myRole !== 'MEMBER') || me.isOversight || me.isStructureAdmin || Boolean(me.isFullRights),
    isHead: data.myRole === 'HEAD' || data.myRole === 'ASSISTANT_HEAD' || me.isOversight || me.isStructureAdmin || Boolean(me.isFullRights),
  };
  const accent = accentColor(workspace.config.theme, d.color);
  const openTab = (t: string) => navValue.open(t as DeptTabKey);
  const env = {
    data,
    viewer,
    onSave: save,
    onContent: async (widgetId: string, patch: Record<string, unknown>) => {
      await departmentsApi.post({ id, action: 'workspace_widget_update', widgetId, patch, baseVersion: workspace.version });
      await load();
    },
    onOpen: openTab,
    canOpen: (t: string) => navValue.visible.has(t),
  };

  // Dec 12 2026: two experiences. People outside the department get the Ministry Discovery page;
  // members, the department's customizers and church leadership get the internal workspace (and can
  // look at the Discovery page with ?view=discovery).
  const insider = data.amIMember || workspace.canCustomize || me.isOversight || me.isStructureAdmin || Boolean(me.isFullRights);
  const discovery = data.discovery || { ready: false, isDefault: true, canCustomize: false, config: defaultDiscovery(), version: 0, leaders: [] };
  const viewingDiscovery = !insider || params.get('view') === 'discovery';
  const customizeMenu = workspace.canCustomize ? (
    <CustomizeMenu
      onWorkspace={() => { setParams({}, { replace: true }); setCustomizing('workspace'); }}
      onDiscovery={() => setCustomizing('discovery')}
      onPreview={() => { setParams({ view: 'discovery' }, { replace: true }); try { window.scrollTo({ top: 0 }); } catch { /* old browsers */ } }}
    />
  ) : null;

  if (customizing === 'discovery' && workspace.canCustomize && data.discovery) {
    return (
      <DiscoveryEditor
        key={`${id}-d-${discovery.version}-${discovery.draftVersion || 0}`}
        data={data}
        onReload={load}
        onExit={(reload, message) => {
          setCustomizing(false);
          if (reload) void load();
          if (message) flash(message);
          try { window.scrollTo({ top: 0 }); } catch { /* old browsers */ }
        }}
      />
    );
  }

  if (viewingDiscovery && customizing !== 'workspace') {
    return (
      <div className="min-h-full bg-[#f7f6f2]">
        {insider ? (
          <div className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            <span className="min-w-0 flex-1">You’re seeing the Discovery page as people who haven’t joined {d.name} see it.</span>
            {workspace.canCustomize ? <button type="button" onClick={() => setCustomizing('discovery')} className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 font-bold">Customize this page</button> : null}
            <button type="button" onClick={() => setParams({}, { replace: true })} className="min-h-[36px] rounded-lg bg-[#0f3d2c] px-3 font-bold text-white">Back to workspace</button>
          </div>
        ) : null}
        <DiscoveryPage
          data={data}
          config={discovery.config}
          onBack={() => navigate('/departments')}
          onJoin={() => save({ action: 'join_request' }, 'Request sent — the department’s leaders will be in touch')}
          onOpenWorkspace={() => setParams({}, { replace: true })}
          actions={<div className="flex flex-wrap items-center justify-end gap-2"><DepartmentSwitcher current={{ id: d.id, name: d.name }} />{customizeMenu}</div>}
        />
        {toast ? (
          <div role="status" className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0d1a14] px-5 py-3 text-sm font-bold text-white shadow-lg">
            <Check size={16} aria-hidden /> {toast}
          </div>
        ) : null}
      </div>
    );
  }

  if (customizing === 'workspace' && workspace.canCustomize) {
    return (
      <WorkspaceEditor
        key={`${id}-${workspace.version}-${workspace.draftVersion || 0}`}
        data={data}
        tabIcons={allowed}
        env={env}
        onSave={save}
        onReload={load}
        onExit={(reload, message) => {
          setCustomizing(false);
          if (reload) void load();
          if (message) flash(message);
          try { window.scrollTo({ top: 0 }); } catch { /* old browsers */ }
        }}
      />
    );
  }

  return (
    <div className="pb-24 min-h-full" style={{ background: pageBackground(workspace.config.theme, accent) }}>
      <div className="mx-auto max-w-6xl px-3 pt-4 sm:px-4 sm:pt-5">
        <WorkspaceHero
          data={data}
          theme={workspace.config.theme}
          accent={accent}
          onBack={() => navigate('/departments')}
          actions={(
            <div className="flex flex-wrap items-center justify-end gap-2">
              <DepartmentSwitcher current={{ id: d.id, name: d.name }} />
              {customizeMenu}
            </div>
          )}
        />
        <div className="mt-4"><WorkspaceTabs tabs={visible} active={tab} onSelect={(k) => setTab(k as Tab)} /></div>
        {workspace.canCustomize && workspace.draft && tab === 'overview' ? (
          <button type="button" onClick={() => setCustomizing('workspace')} className="mt-3 flex w-full items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900">
            <SlidersHorizontal size={16} className="shrink-0" aria-hidden /> <span className="min-w-0 flex-1">There is an unpublished draft of this workspace{workspace.draft.updatedByName ? ` (saved by ${workspace.draft.updatedByName})` : ''}. Only people who customize can see it.</span> <b className="shrink-0">Open →</b>
          </button>
        ) : null}
      </div>

      <DeptNavContext.Provider value={navValue}>
      <div className="max-w-6xl mx-auto px-3 pt-6 sm:px-4">
        {data.actingHead && (
          <p className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
            <b>{data.actingHead.name}</b> is Acting Head through {actingHeadDate.format(new Date(data.actingHead.endsAt))} (Uganda time).
          </p>
        )}
        {tab === 'overview' ? (
          <>
            {(data.canInviteToKaLink || data.canCreateKaLinkRoom) &&
              !workspace.config.sections.some((section) => !section.hidden &&
                section.widgets.some((widget) => widget.type === 'ka_link')) && (
                <section className="mb-5 rounded-2xl border border-[#ebe6d8] bg-white p-4">
                  <h2 className="mb-3 text-lg font-bold text-[#0d1a14]">Department Ka Link</h2>
                  <KaLinkBody key={id} env={{ ...env, accent, editing: false }} light={false} />
                </section>
              )}
            <WorkspaceGrid config={workspace.config} env={{ ...env, accent, editing: false }} />
            {!data.can['finance.view'] && data.amIMember ? (
              <p className="mt-6 flex items-start gap-2 rounded-2xl border border-gray-100 bg-white p-4 text-xs text-gray-500">
                <Lock size={14} className="mt-0.5 shrink-0" aria-hidden /> Money matters (requisitions and budgets) are visible to the Head, Treasurer, Finance and Pastors only.
              </p>
            ) : null}
          </>
        ) : null}
        {tab === 'schedule' ? <TeamSchedule key={id} data={data} onSave={save} /> : null}
        {tab === 'activities' ? <Activities data={data} onSave={save} /> : null}
        {tab === 'communication' ? <Announcements data={data} onSave={save} /> : null}
        {tab === 'members' ? <Members data={data} onSave={save} /> : null}
        {tab === 'audit' ? <Audit data={data} /> : null}
        {tab === 'settings' ? <SettingsTab key={id} data={data} onSave={save} /> : null}
        {tab === 'attendance' ? <Attendance data={data} onSave={save} /> : null}
        {tab === 'reports' ? <Reports data={data} onSave={save} onReload={load} /> : null}
        {tab === 'requisitions' ? <Requisitions data={data} onSave={save} onReload={load} /> : null}
      </div>
      </DeptNavContext.Provider>

      {toast ? (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#0d1a14] px-5 py-3 text-sm font-bold text-white shadow-lg flex items-center gap-2">
          <Check size={16} aria-hidden /> {toast}
        </div>
      ) : null}
    </div>
  );
}

function BackLink({ onClick, light }: { onClick: () => void; light?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`flex items-center gap-2 text-sm font-bold min-h-[36px] ${light ? 'text-white/85' : 'text-gray-500'}`}>
      <ArrowLeft size={16} aria-hidden /> All departments
    </button>
  );
}

function Card({ title, icon, action, children }: { title: string; icon: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-black text-[#0d1a14]">{icon} {title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Avatar({ name, color }: { name: string; color: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('');
  return <span className="h-9 w-9 shrink-0 rounded-full text-xs font-black flex items-center justify-center text-white" style={{ background: color }}>{initials || '?'}</span>;
}

function Members({ data, onSave }: { data: DepartmentDetail; onSave: (b: Record<string, unknown>, done?: string) => Promise<void> }) {
  const { can, me, department: d } = data;
  const members = data.members || [];
  const fullAssign = me.isStructureAdmin || Boolean(me.isFullRights);
  const assignable: readonly DeptRole[] = fullAssign ? DEPT_ROLES : data.myRole === 'HEAD' ? HEAD_ASSIGNABLE : LEADER_ASSIGNABLE;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ id: string; name: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [newRole, setNewRole] = useState<DeptRole>('MEMBER');
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState('');
  const [filter, setFilter] = useState('');
  const inDept = useMemo(() => new Set(members.map((m) => m.userId)), [members]);
  // Dec 4: custom roles (set up in Settings); the Head or an admin hands them out.
  const customRoles = data.customRoles || [];
  const canGiveCustom = customRoles.length > 0 && (me.isStructureAdmin || data.myRole === 'HEAD');

  const [searchMsg, setSearchMsg] = useState('');
  useEffect(() => {
    setSearchMsg('');
    if (query.trim().length < 2) { setResults([]); return; }
    let live = true;
    const t = window.setTimeout(async () => {
      setSearching(true);
      try {
        const found = await searchPeople(query, data.department.id);
        if (!live) return;
        setResults(found);
        if (!found.length) setSearchMsg(`No one found called “${query.trim()}”. Try their profile name or full sign-in email.`);
      } catch (e) {
        if (live) { setResults([]); setSearchMsg((e as Error).message || 'Search is not working right now. Please try again.'); }
      } finally {
        if (live) setSearching(false);
      }
    }, 300);
    return () => { live = false; window.clearTimeout(t); };
  }, [query, data.department.id]);

  const act = async (userId: string, body: Record<string, unknown>, done: string) => {
    setBusyId(userId);
    setErr('');
    try { await onSave({ userId, ...body }, done); } catch (e) { setErr((e as Error).message); } finally { setBusyId(''); }
  };

  const shown = members.filter((m) => !filter || m.name.toLowerCase().includes(filter.toLowerCase()));

  const leaders = members.filter((m) => m.deptRole !== 'MEMBER').length;
  const withCustom = members.filter((m) => m.customRoleId).length;
  return (
    <TabLayout
      color={d.color}
      icon={<Users size={22} />}
      title="Members"
      subtitle={can['members.manage'] ? 'Everyone in the department and their roles. Add people, change roles, or give an extra role.' : 'Everyone in the department and their roles.'}
      stats={
        <>
          <StatTile label="People" value={members.length} color={d.color} />
          <StatTile label="Leaders" value={leaders} hint="Head, assistants, secretary, treasurer" />
          <StatTile label="Members" value={members.length - leaders} />
          <StatTile label="Extra roles" value={withCustom} hint={customRoles.length ? `${customRoles.length} role${customRoles.length === 1 ? '' : 's'} set up` : 'Set up in Settings'} />
        </>
      }
    >
    {Boolean(data.joins?.requests.length) && (
      <div className="mb-5">
        <Card title="Join requests" icon={<UserPlus size={18} className="text-[#b8862f]" />}>
          <ul className="divide-y divide-gray-100">
            {data.joins?.requests.map((request) => (
              <li key={request.userId} className="flex flex-wrap items-center gap-3 py-2">
                <span className="mr-auto font-bold">{request.name}</span>
                {[true, false].map((approve) => (
                  <button key={String(approve)} type="button" disabled={Boolean(busyId)}
                    className="min-h-[44px] rounded-xl border border-gray-200 px-3 text-sm font-bold"
                    onClick={() => void act(request.userId, { action: 'join_decide', approve }, approve ? 'Request approved' : 'Request declined')}>
                    {approve ? 'Approve' : 'Decline'}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    )}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card title={`People · ${members.length}`} icon={<Users size={18} className="text-[#b8862f]" />}>
        {members.length > 8 ? (
          <label className="relative block mb-3">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a person" className="w-full min-h-[44px] rounded-xl border border-gray-200 pl-9 pr-3 text-sm" />
          </label>
        ) : null}
        {err ? <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p> : null}
        {shown.length ? (
          <ul className="divide-y divide-gray-50">
            {shown.map((m) => {
              const editable = can['members.manage'] && (fullAssign || (m.userId !== data.me_id && assignable.includes(m.deptRole)));
              return (
                <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar name={m.name} color={d.color} />
                  <span className="flex-1 min-w-[8rem]">
                    <span className="flex items-center gap-2 font-bold text-sm text-[#0d1a14]">
                      <span className="truncate">{m.name}</span>
                      {m.customRoleLabel && !canGiveCustom ? <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black" style={{ background: `${d.color}14`, color: d.color }}>{m.customRoleLabel}</span> : null}
                    </span>
                    <span className="block text-xs text-gray-400">Joined {new Date(m.joinedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>
                  </span>
                  {canGiveCustom ? (
                    <select
                      value={m.customRoleId || ''}
                      disabled={busyId === m.userId}
                      onChange={(e) => void act(m.userId, { action: 'member_custom_role', customRoleId: e.target.value || null }, e.target.value ? 'Role given' : 'Role removed')}
                      className="min-h-[40px] max-w-[11rem] rounded-xl border border-dashed bg-white px-2 text-sm font-bold"
                      style={{ borderColor: `${d.color}55`, color: m.customRoleId ? d.color : '#9ca3af' }}
                      aria-label={`Extra role for ${m.name}`}
                    >
                      <option value="">No extra role</option>
                      {customRoles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                  ) : null}
                  {editable ? (
                    <>
                      <select
                        value={m.deptRole}
                        disabled={busyId === m.userId}
                        onChange={(e) => void act(m.userId, { action: 'set_member', deptRole: e.target.value, title: m.title }, 'Role updated')}
                        className="min-h-[40px] rounded-xl border border-gray-200 bg-white px-2 text-sm font-bold text-gray-700"
                        aria-label={`Role for ${m.name}`}
                      >
                        {assignable.map((r) => <option key={r} value={r}>{DEPT_ROLE_LABELS[r]}</option>)}
                      </select>
                      <button
                        type="button"
                        disabled={busyId === m.userId}
                        onClick={() => { if (window.confirm(`Remove ${m.name} from ${d.name}?`)) void act(m.userId, { action: 'remove_member' }, 'Removed'); }}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-red-50 text-red-600 flex items-center justify-center disabled:opacity-50"
                        aria-label={`Remove ${m.name}`}
                      >
                        <Trash2 size={16} aria-hidden />
                      </button>
                    </>
                  ) : (
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${ROLE_STYLE[m.deptRole]}`}>{DEPT_ROLE_LABELS[m.deptRole]}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-gray-400">{members.length ? 'No one matches.' : 'No one in this department yet.'}</p>}
      </Card>

      {can['members.manage'] ? (
        <Card title="Add people" icon={<UserPlus size={18} className="text-[#b8862f]" />}>
          <label className="block text-xs font-bold text-gray-500">Role
            <select value={newRole} onChange={(e) => setNewRole(e.target.value as DeptRole)} className="mt-1 w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-gray-700">
              {assignable.map((r) => <option key={r} value={r}>{DEPT_ROLE_LABELS[r]}</option>)}
            </select>
          </label>
          <label className="relative block mt-3">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email" className="w-full min-h-[44px] rounded-xl border border-gray-200 pl-9 pr-9 text-sm" />
            {searching ? <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-gray-400" aria-hidden /> : null}
          </label>
          {query.trim().length === 1 ? <p className="mt-2 text-xs text-gray-400">Type at least 2 characters.</p> : null}
          {searchMsg && !searching ? <p className="mt-2 text-xs text-gray-500">{searchMsg}</p> : null}
          <ul className="mt-2 divide-y divide-gray-50">
            {results.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <span className="flex-1 min-w-0 font-bold text-sm text-[#0d1a14] truncate">{p.name}</span>
                {inDept.has(p.id) ? (
                  <span className="text-xs font-bold text-gray-400">Already in</span>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void act(p.id, { action: 'set_member', deptRole: newRole }, `${p.name} added`).then(() => setQuery(''))}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0f3d2c] text-xs font-bold text-white disabled:opacity-50"
                  >
                    Add
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!fullAssign ? <p className="mt-3 text-xs text-gray-400">{data.myRole === 'HEAD' ? 'You can appoint your Assistant Head, Treasurer and Secretary. Only an admin names the Head.' : 'The Head or an admin appoints the Assistant Head and Treasurer.'}</p> : null}
          {fullAssign ? <p className="mt-3 text-xs text-gray-400">Naming a new Head moves the current Head to Assistant Head.</p> : null}
          {canGiveCustom ? <p className="mt-2 text-xs text-gray-400">Give someone an <b>extra role</b> from the dashed menu next to their name. Roles are set up in <b>Settings</b>.</p> : null}
        </Card>
      ) : null}
    </div>
    </TabLayout>
  );
}

function Audit({ data }: { data: DepartmentDetail }) {
  const d = data.department;
  const names = new Map((data.members || data.leadership).map((m) => [m.userId, m.name]));
  const nameOf = (uid: string) => names.get(uid) || 'a former member';
  const rows = data.audit || [];
  const week = rows.filter((r) => Date.now() - +new Date(r.at) < 7 * 864e5).length;
  const people = new Set(rows.map((r) => r.actor)).size;
  return (
    <TabLayout
      color={d.color}
      icon={<History size={22} />}
      title="Audit trail"
      subtitle="Every change to this department, newest first. Entries cannot be edited or deleted."
      stats={
        <>
          <StatTile label="Recent changes" value={rows.length} hint="Last 50 shown" />
          <StatTile label="This week" value={week} color={d.color} />
          <StatTile label="People" value={people} hint="Who made changes" />
          <StatTile label="Last change" value={rows[0] ? new Date(rows[0].at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'} />
        </>
      }
      aside={<NoteCard icon={<Lock size={14} />}>The audit trail keeps the department accountable. Only leaders, Pastors, the Apostle and admins can see it.</NoteCard>}
    >
      <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-[0_1px_2px_rgba(13,26,20,0.04)]">
        {rows.length ? (
          <ol className="relative border-l-2 border-gray-100 ml-2 space-y-5">
            {rows.map((r) => (
              <li key={r.id} className="pl-5 relative">
                <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white" style={{ background: d.color }} aria-hidden />
                <p className="text-sm text-gray-700"><b className="text-[#0d1a14]">{r.actor}</b> {describeAudit(r, nameOf)}</p>
                <p className="text-xs text-gray-400">{new Date(r.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p>
              </li>
            ))}
          </ol>
        ) : <p className="py-6 text-center text-sm text-gray-400">No changes recorded yet.</p>}
      </section>
    </TabLayout>
  );
}

/** Dec 11 2026: the department's own Ka Link room — members join, Head / Assistant Head start and invite. */
const actingHeadDate = new Intl.DateTimeFormat('en-UG', {
  dateStyle: 'medium',
  timeZone: 'Africa/Kampala',
});

function ActingHeadSettings({ data, onSave }: {
  data: DepartmentDetail;
  onSave: (body: Record<string, unknown>, done: string) => Promise<void>;
}) {
  const appointment = data.actingHead;
  const dateInput = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Kampala' });
  const [userId, setUserId] = useState(appointment?.userId || '');
  const [endDate, setEndDate] = useState(appointment ? dateInput.format(new Date(appointment.endsAt)) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const assistants = data.leadership.filter((member) => member.deptRole === 'ASSISTANT_HEAD');

  async function save(ending: boolean) {
    setBusy(true);
    setError('');
    try {
      await onSave(
        { action: 'set_acting_head', userId: ending ? null : userId, endDate },
        ending ? 'Acting Head assignment ended' : 'Acting Head assigned',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the Acting Head assignment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Acting Head" icon={<Users size={18} className="text-[#b8862f]" />}>
      {!assistants.length ? (
        <p className="text-sm text-gray-600">Appoint an Assistant Head in the Members tab to set up temporary cover.</p>
      ) : (
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save(false); }}>
          <p className="text-sm text-gray-600">Give an Assistant Head Head rights in this department through the end of the selected day in Uganda.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">Assistant Head
              <select required disabled={busy} value={userId} onChange={(event) => setUserId(event.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-xl border border-gray-200 bg-white px-3 font-normal">
                <option value="">Choose an Assistant Head</option>
                {assistants.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-bold">Last day as Acting Head
              <input required disabled={busy} type="date" min={dateInput.format(new Date())} value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-xl border border-gray-200 bg-white px-3 font-normal" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !userId || !endDate}
              className="min-h-[44px] rounded-xl bg-[#0f3d2c] px-4 text-sm font-bold text-white disabled:opacity-40">
              {appointment ? 'Update assignment' : 'Assign Acting Head'}
            </button>
            {appointment && (
              <button type="button" disabled={busy} onClick={() => void save(true)}
                className="min-h-[44px] rounded-xl border border-gray-200 px-4 text-sm font-bold disabled:opacity-40">End assignment now</button>
            )}
          </div>
        </form>
      )}
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
    </Card>
  );
}

function SettingsTab({ data, onSave }: { data: DepartmentDetail; onSave: (b: Record<string, unknown>, done?: string) => Promise<void> }) {
  const d = data.department;
  const [name, setName] = useState(d.name);
  const [color, setColor] = useState(d.color);
  const [kaLinkRoom, setKaLinkRoom] = useState(data.kaLink?.channelId || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setErr('');
    try { await onSave({ action: 'update', ...body }, done); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const dirty = name !== d.name || color !== d.color;
  const canArchive = data.me.isStructureAdmin || Boolean(data.me.isFullRights);
  return (
    <TabLayout
      color={d.color}
      icon={<Settings2 size={22} />}
      title="Settings"
      subtitle="Name, colour, roles & rights, and whether the department is shown to members. Every change is kept in the Audit trail."
    >
      <div className="space-y-5">
      {data.canSetActingHead && <ActingHeadSettings key={JSON.stringify(data.actingHead)} data={data} onSave={onSave} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Name & colour" icon={<Settings2 size={18} className="text-[#b8862f]" />}>
          {/* Dec 4: live preview of how the department header will look. */}
          <div className="mb-5 flex items-center gap-3 rounded-2xl p-4 text-white transition-colors" style={{ background: color }} aria-label="Preview">
            <span className="h-11 w-11 shrink-0 rounded-xl bg-white/15 flex items-center justify-center"><DeptIcon name={d.icon} size={22} /></span>
            <span className="min-w-0">
              <span className="block text-lg font-black truncate">{name.trim() || 'Department name'}</span>
              <span className="block text-xs text-white/75">Preview</span>
            </span>
          </div>
          <label className="block text-sm font-bold text-gray-700">Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="mt-1 w-full min-h-[48px] rounded-xl border border-gray-200 px-3 text-base font-normal" />
          </label>
          <p className="mt-4 text-sm font-bold text-gray-700">Colour</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} className={`h-10 w-10 rounded-full flex items-center justify-center ring-offset-2 transition-transform hover:scale-105 ${color === c ? 'ring-2 ring-[#0d1a14]' : ''}`} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={color === c}>
                {color === c ? <Check size={16} className="text-white" aria-hidden /> : null}
              </button>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || !dirty} onClick={() => void run({ ...(name !== d.name ? { name } : {}), ...(color !== d.color ? { color } : {}) }, 'Saved')} className="min-h-[44px] px-5 rounded-xl bg-[#0f3d2c] text-sm font-bold text-white disabled:opacity-40">Save changes</button>
            {dirty ? <button type="button" disabled={busy} onClick={() => { setName(d.name); setColor(d.color); }} className="min-h-[44px] px-4 rounded-xl text-sm font-bold text-gray-500">Undo</button> : null}
          </div>
        </Card>

        {canArchive ? <section className={`rounded-3xl border p-5 ${d.isActive ? 'border-red-100 bg-red-50/40' : 'border-gray-100 bg-white'}`}>
          <p className={`text-[11px] font-black uppercase tracking-wider ${d.isActive ? 'text-red-600' : 'text-gray-400'}`}>{d.isActive ? 'Danger zone' : 'Archived'}</p>
          <h2 className="mt-1 flex items-center gap-2 text-base font-black text-[#0d1a14]"><Lock size={18} className="text-[#b8862f]" /> {d.isActive ? 'Archive department' : 'Restore department'}</h2>
          <p className="mt-2 text-sm text-gray-500">{d.isActive ? 'Archiving hides the department from members. Its people and history are kept and it can be restored.' : 'Restoring makes the department visible to members again.'}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => { if (!d.isActive || window.confirm(`Archive ${d.name}?`)) void run({ isActive: !d.isActive }, d.isActive ? 'Archived' : 'Restored'); }}
            className={`mt-4 min-h-[44px] px-5 rounded-xl text-sm font-bold disabled:opacity-40 ${d.isActive ? 'bg-white border border-red-200 text-red-700 hover:bg-red-50' : 'bg-[#0f3d2c] text-white'}`}
          >
            {d.isActive ? 'Archive' : 'Restore'}
          </button>
        </section> : (
          <section className="rounded-3xl border border-gray-100 bg-white p-5">
            <p className="text-[11px] font-black uppercase tracking-wider text-gray-400">As Head you can</p>
            <ul className="mt-2 space-y-1.5 text-sm text-gray-600 list-disc pl-5">
              <li>Add and remove members, and appoint your Assistant Head, Treasurer and Secretary</li>
              <li>Plan, edit, cancel and delete activities</li>
              <li>Record attendance, write and delete reports, post and remove announcements</li>
              <li>Raise and cancel requisitions</li>
              <li>Add roles and choose what each role can do (below)</li>
            </ul>
            <p className="mt-3 text-xs text-gray-400">Only an admin can name a new Head or archive the department.</p>
          </section>
        )}
      </div>
      {data.me.isStructureAdmin && (
        <Card title="Ka Link room" icon={<Settings2 size={18} className="text-[#b8862f]" />}>
          {data.kaLink ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">Link a Ka Link room to this department. Its members get in automatically and its Head or Assistant Head starts calls. The Head can also create a new room from the Overview tab.</p>
              <label className="block text-sm font-bold text-gray-700">
                Ministry room
                <select value={kaLinkRoom} onChange={(e) => setKaLinkRoom(e.target.value)} className="mt-1 block min-h-[44px] w-full rounded-xl border border-gray-200 bg-white px-3 text-base font-normal">
                  <option value="">No linked room</option>
                  {!data.kaLink.rooms.length && !kaLinkRoom && <option disabled>No eligible unassigned rooms</option>}
                  {kaLinkRoom && !data.kaLink.rooms.some((room) => room.id === kaLinkRoom) && (
                    <option value={kaLinkRoom}>Previously linked room (unavailable)</option>
                  )}
                  {data.kaLink.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
                </select>
              </label>
              <button type="button" disabled={busy || kaLinkRoom === (data.kaLink.channelId || '')}
                onClick={() => void run({ action: 'set_ka_link_room', channelId: kaLinkRoom || null }, 'Ka Link room saved')}
                className="min-h-[44px] rounded-xl bg-[#0f3d2c] px-5 text-sm font-bold text-white disabled:opacity-40">
                Save Ka Link room
              </button>
            </div>
          ) : <p className="text-sm text-gray-600">Ka Link room linking is unavailable. Check that the database update has been applied.</p>}
        </Card>
      )}
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      {/* Dec 4: what each role can do in this department, and roles the department adds. */}
      <RolesRights data={data} onSave={onSave} />
      </div>
    </TabLayout>
  );
}
