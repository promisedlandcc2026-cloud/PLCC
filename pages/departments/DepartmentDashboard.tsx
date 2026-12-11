import { CHAT_ORIGIN } from '../../lib/awcOne';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Activities, { ActivityMeta, DateBlock } from './Activities';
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
  ClipboardCheck,
  Crown,
  FileText,
  History,
  Loader2,
  Lock,
  Megaphone,
  Phone,
  Pencil,
  Search,
  Settings2,
  ShieldCheck,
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
  fmtDay,
  fmtTime,
  describeAudit,
  searchPeople,
  type DepartmentDetail,
  type DeptRole,
} from '../../lib/departments';
import { DeptIcon } from './DeptIcon';
import { DeptNavContext, NoteCard, StatTile, TabLayout, type DeptIntent, type DeptNav } from './TabKit';
import TeamSchedule from './TeamSchedule';
import DepartmentSidebar from './DepartmentSidebar';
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

  const load = useCallback(async () => {
    try {
      setData(await departmentsApi.get(id));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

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
  const tabs: { key: Tab; label: string; icon: React.ReactNode; show: boolean; soon?: boolean }[] = [
    { key: 'overview', label: 'Overview', icon: <FileText size={16} />, show: true },
    { key: 'members', label: 'Members', icon: <Users size={16} />, show: can['members.view'] },
    { key: 'schedule', label: 'Schedule', icon: <CalendarDays size={16} />, show: data.department.isActive && (data.amIMember || data.canSchedule) },
    { key: 'activities', label: 'Activities', icon: <CalendarDays size={16} />, show: Boolean(data.activities) || !data.phase2Ready && (data.amIMember || me.isOversight) },
    { key: 'attendance', label: 'Attendance', icon: <CalendarCheck size={16} />, show: Boolean(data.attendance || data.myAttendance) || (!data.phase3Ready && (data.amIMember || me.isOversight)) },
    { key: 'reports', label: 'Reports', icon: <BarChart3 size={16} />, show: Boolean(data.reports) || (!data.phase3Ready && (can['reports.submit'] || me.isOversight)) },
    { key: 'requisitions', label: 'Requisitions', icon: <Wallet size={16} />, show: Boolean(data.requisitions) || (!data.phase3Ready && can['finance.view']) },
    { key: 'communication', label: 'Announcements', icon: <Megaphone size={16} />, show: Boolean(data.announcements) || !data.phase2Ready && (data.amIMember || me.isOversight || me.isStructureAdmin) },
    { key: 'audit', label: 'Audit trail', icon: <History size={16} />, show: can['audit.view'] },
    { key: 'settings', label: 'Settings', icon: <Settings2 size={16} />, show: me.isStructureAdmin || Boolean(me.isFullRights) || data.myRole === 'HEAD' },
  ];
  const visible = tabs.filter((t) => t.show);
  const tab = visible.find((item) => item.key === requestedTab)?.key ?? 'overview';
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
  const head = data.leadership.find((l) => l.deptRole === 'HEAD');

  return (
    <div className="pb-24">
      {/* Hero */}
      <div className="text-white" style={{ background: `linear-gradient(135deg, ${d.color}, ${d.color}cc)` }}>
        <div className="max-w-6xl mx-auto px-4 pt-5 pb-6">
          <BackLink onClick={() => navigate('/departments')} light />
          <div className="mt-4 flex items-start gap-4">
            <span className="h-14 w-14 shrink-0 rounded-2xl bg-white/15 flex items-center justify-center"><DeptIcon name={d.icon} size={28} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-black">{d.name}</h1>
                {!d.isActive ? <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">Archived</span> : null}
              </div>
              <p className="mt-1 text-white/85 max-w-2xl text-sm sm:text-base">{d.mission || 'No mission written yet.'}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                {data.myRole ? <span className="rounded-full bg-white px-3 py-1" style={{ color: d.color }}>You: {DEPT_ROLE_LABELS[data.myRole]}{data.myCustomRole ? ` · ${data.myCustomRole.label}` : ''}</span> : null}
                {me.isOversight ? <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1"><ShieldCheck size={13} /> Oversight</span> : null}
                <span className="rounded-full bg-white/15 px-3 py-1">{head ? `Head: ${head.name}` : 'No head yet'}</span>
                <span className="rounded-full bg-white/15 px-3 py-1">{data.memberCount} {data.memberCount === 1 ? 'person' : 'people'}</span>
              </div>
            </div>
          </div>
        </div>
        {/* Tabs */}
        <div className="max-w-6xl mx-auto px-2 overflow-x-auto no-scrollbar">
          <nav className="flex gap-1 min-w-max" aria-label="Department sections">
            {visible.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-t-xl text-sm font-bold transition-colors ${tab === t.key ? 'bg-[#f7f6f2] text-[#0d1a14]' : 'text-white/80 hover:text-white'}`}
                aria-current={tab === t.key ? 'page' : undefined}
              >
                {t.icon} {t.label}
                {t.soon ? <span className={`ml-0.5 rounded px-1 text-[9px] uppercase ${tab === t.key ? 'bg-gray-200 text-gray-500' : 'bg-white/15'}`}>Soon</span> : null}
              </button>
            ))}
          </nav>
        </div>
      </div>

      <DeptNavContext.Provider value={navValue}>
      <div className="max-w-6xl mx-auto px-4 pt-6">
        {tab === 'overview' ? (
          <>
            {Boolean(data.publishedActivities?.length) && (
              <div className="mb-5">
                <Card title="Upcoming church activities" icon={<CalendarDays size={18} className="text-[#b8862f]" />}>
                  <ul className="space-y-4">
                    {data.publishedActivities.map((activity) => (
                      <li key={activity.id}>
                        <h3 className="font-bold">{activity.title}</h3>
                        <p className="text-sm text-gray-600">{fmtDay(activity.startsAt)} · {fmtTime(activity.startsAt)} EAT{activity.location ? ` · ${activity.location}` : ''}</p>
                        {activity.description && <p className="whitespace-pre-wrap text-sm">{activity.description}</p>}
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
            )}
            {!data.amIMember && data.joins && <JoinButton key={id} requested={data.joins.requested} onSave={save} />}
            <KaLinkRoomCard key={`ka-${id}`} data={data} onSave={save} />
            {(data.canInviteToKaLink || data.canCreateKaLinkRoom) && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-gray-100 bg-white p-4">
                <p className="text-sm text-gray-600"><b className="text-[#0d1a14]">Pop-up announcement</b> · send a message that pops up for every member of {d.name} when they open PLCC ONE, Ka Link or Tribes.</p>
                <a href="#/departments/pop-ups" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0f3d2c] px-4 text-sm font-bold text-white"><Megaphone size={16} /> Send announcement</a>
              </div>
            )}
            <Overview data={data} onSave={save} onOpen={setTab} canOpen={(t) => navValue.visible.has(t as Tab)} />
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
        {tab === 'requisitions' ? <Requisitions data={data} onSave={save} /> : null}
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

function EditButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-[36px] px-3 rounded-lg bg-gray-50 text-xs font-bold text-gray-600 flex items-center gap-1.5">
      <Pencil size={13} aria-hidden /> Edit
    </button>
  );
}

/** Edit a list as one item per line. */
function ListEditor({ initial, placeholder, onCancel, onSave }: { initial: string[]; placeholder: string; onCancel: () => void; onSave: (v: string[]) => Promise<void> }) {
  const [text, setText] = useState(initial.join('\n'));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={Math.max(4, initial.length + 1)} placeholder={placeholder} className="w-full rounded-xl border border-gray-200 p-3 text-base" />
      <p className="text-xs text-gray-400 mt-1">One per line · up to 15</p>
      {err ? <p className="text-sm text-red-600 mt-1">{err}</p> : null}
      <div className="mt-3 flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="min-h-[40px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">Cancel</button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr('');
            try { await onSave(text.split('\n').map((s) => s.trim()).filter(Boolean)); } catch (e) { setErr((e as Error).message); setBusy(false); }
          }}
          className="min-h-[40px] px-4 rounded-xl bg-[#0f3d2c] text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

function Overview({ data, onSave, onOpen, canOpen }: { data: DepartmentDetail; onSave: (b: Record<string, unknown>, done?: string) => Promise<void>; onOpen: (t: Tab) => void; canOpen: (t: string) => boolean }) {
  const { department: d, can } = data;
  const [editing, setEditing] = useState<'' | 'mission' | 'coreValues' | 'responsibilities' | 'accountability'>('');
  const [mission, setMission] = useState(d.mission);
  const [busy, setBusy] = useState(false);
  const edit = (k: typeof editing) => (can['profile.edit'] ? <EditButton onClick={() => setEditing(k)} /> : null);
  const empty = (t: string) => <p className="text-sm text-gray-400">{t}</p>;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5 min-w-0">
        <Card title="Mission" icon={<FileText size={18} className="text-[#b8862f]" />} action={editing !== 'mission' ? edit('mission') : null}>
          {editing === 'mission' ? (
            <div>
              <textarea value={mission} onChange={(e) => setMission(e.target.value)} maxLength={600} rows={3} className="w-full rounded-xl border border-gray-200 p-3 text-base" />
              <div className="mt-3 flex gap-2 justify-end">
                <button type="button" onClick={() => { setMission(d.mission); setEditing(''); }} className="min-h-[40px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">Cancel</button>
                <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onSave({ action: 'update', mission }); setEditing(''); } finally { setBusy(false); } }} className="min-h-[40px] px-4 rounded-xl bg-[#0f3d2c] text-sm font-bold text-white disabled:opacity-50">Save</button>
              </div>
            </div>
          ) : d.mission ? <p className="text-gray-700 leading-relaxed">{d.mission}</p> : empty('No mission written yet.')}
        </Card>

        <Card title="Responsibilities" icon={<ClipboardCheck size={18} className="text-[#b8862f]" />} action={editing !== 'responsibilities' ? edit('responsibilities') : null}>
          {editing === 'responsibilities' ? (
            <ListEditor initial={d.responsibilities} placeholder="What this department is responsible for" onCancel={() => setEditing('')} onSave={async (v) => { await onSave({ action: 'update', responsibilities: v }); setEditing(''); }} />
          ) : d.responsibilities.length ? (
            <ol className="space-y-2.5">
              {d.responsibilities.map((r, i) => (
                <li key={i} className="flex gap-3 text-gray-700">
                  <span className="h-6 w-6 shrink-0 rounded-full text-xs font-black flex items-center justify-center text-white" style={{ background: d.color }}>{i + 1}</span>
                  <span className="pt-0.5">{r}</span>
                </li>
              ))}
            </ol>
          ) : empty('No responsibilities listed yet.')}
        </Card>

        <Card title="Accountability" icon={<ShieldCheck size={18} className="text-[#b8862f]" />} action={editing !== 'accountability' ? edit('accountability') : null}>
          {editing === 'accountability' ? (
            <ListEditor initial={d.accountability} placeholder="What this department must report or keep" onCancel={() => setEditing('')} onSave={async (v) => { await onSave({ action: 'update', accountability: v }); setEditing(''); }} />
          ) : d.accountability.length ? (
            <ul className="space-y-2.5">
              {d.accountability.map((r, i) => (
                <li key={i} className="flex gap-3 text-gray-700">
                  <Check size={18} className="shrink-0 mt-0.5 text-emerald-600" aria-hidden />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          ) : empty('No accountability requirements yet.')}
          <p className="mt-4 rounded-xl bg-[#f7f6f2] px-3 py-2 text-xs text-gray-500">Reports to: the Pastors and the Apostle.</p>
        </Card>
      </div>

      <div className="space-y-5 min-w-0">
        {/* Dec 10 2026: each department arranges this sidebar itself (Customize). */}
        <DepartmentSidebar
          data={data}
          onSave={onSave}
          onOpen={(t) => onOpen(t as Tab)}
          canOpen={canOpen}
          builtIn={(type, title) => {
            if (type === 'coming_up') return <ComingUp data={data} onOpen={onOpen} title={title} />;
            if (type === 'core_values') return (
              <Card title={title} icon={<Crown size={18} className="text-[#b8862f]" />} action={editing !== 'coreValues' ? edit('coreValues') : null}>
                {editing === 'coreValues' ? (
                  <ListEditor initial={d.coreValues} placeholder="e.g. Faithfulness" onCancel={() => setEditing('')} onSave={async (v) => { await onSave({ action: 'update', coreValues: v }); setEditing(''); }} />
                ) : d.coreValues.length ? (
                  <div className="flex flex-wrap gap-2">
                    {d.coreValues.map((v, i) => (
                      <span key={i} className="rounded-full px-3 py-1.5 text-sm font-bold" style={{ background: `${d.color}14`, color: d.color }}>{v}</span>
                    ))}
                  </div>
                ) : empty('No core values yet.')}
              </Card>
            );
            return (
              <Card title={title} icon={<Users size={18} className="text-[#b8862f]" />}>
                {data.leadership.length ? (
                  <ul className="divide-y divide-gray-50">
                    {data.leadership.map((l) => (
                      <li key={l.userId} className="flex items-center gap-3 py-2.5">
                        <Avatar name={l.name} color={d.color} />
                        <span className="flex-1 min-w-0">
                          <span className="block font-bold text-sm text-[#0d1a14] truncate">{l.name}</span>
                          {l.title ? <span className="block text-xs text-gray-400 truncate">{l.title}</span> : null}
                        </span>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${ROLE_STYLE[l.deptRole]}`}>{DEPT_ROLE_LABELS[l.deptRole]}</span>
                      </li>
                    ))}
                  </ul>
                ) : empty(data.me.isStructureAdmin ? 'No leaders yet. Add a Head in the Members tab.' : 'No leaders assigned yet.')}
              </Card>
            );
          }}
        />

        {!data.can['finance.view'] && data.amIMember ? (
          <p className="flex items-start gap-2 rounded-2xl bg-white border border-gray-100 p-4 text-xs text-gray-500">
            <Lock size={14} className="shrink-0 mt-0.5" aria-hidden /> Money matters (requisitions and budgets) are visible to the Head, Treasurer, Finance and Pastors only.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Next approved activity and the latest announcement, on the Overview. */
function ComingUp({ data, onOpen, title = 'Coming up' }: { data: DepartmentDetail; onOpen: (t: Tab) => void; title?: string }) {
  const d = data.department;
  const next = (data.activities || [])
    .filter((a) => a.status === 'APPROVED' && +new Date(a.endsAt || a.startsAt) >= Date.now())
    .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))[0];
  const pending = (data.activities || []).filter((a) => a.status === 'PENDING' || a.status === 'REJECTED').length;
  const latest = [...(data.announcements || [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || +new Date(b.createdAt) - +new Date(a.createdAt))[0];
  if (!data.activities && !data.announcements) return null;
  return (
    <Card title={title} icon={<CalendarDays size={18} className="text-[#b8862f]" />}>
      {next ? (
        <button type="button" onClick={() => onOpen('activities')} className="w-full text-left flex gap-3">
          <DateBlock iso={next.startsAt} color={d.color} />
          <span className="min-w-0">
            <span className="block font-black text-[#0d1a14] truncate">{next.title}</span>
            <ActivityMeta a={next} />
          </span>
        </button>
      ) : <p className="text-sm text-gray-400">No approved activities coming up.</p>}
      {pending && (data.can['activities.plan'] || data.me.isOversight) ? (
        <button type="button" onClick={() => onOpen('activities')} className="mt-3 w-full rounded-xl bg-amber-50 px-3 py-2 text-left text-xs font-bold text-amber-800">{pending} waiting for approval or changes →</button>
      ) : null}
      {latest ? (
        <button type="button" onClick={() => onOpen('communication')} className="mt-4 w-full text-left border-t border-gray-50 pt-3">
          <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-gray-400"><Megaphone size={12} aria-hidden /> Latest announcement</span>
          <span className="mt-1 block font-bold text-sm text-[#0d1a14] truncate">{latest.title}</span>
          {latest.body ? <span className="block text-xs text-gray-500 line-clamp-2">{latest.body}</span> : null}
        </button>
      ) : null}
    </Card>
  );
}

function JoinButton({ requested, onSave }: { requested: boolean; onSave: (body: Record<string, unknown>, message?: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="mb-5">
      <button type="button" className="min-h-[44px] rounded-xl bg-[#0f3d2c] px-4 font-bold text-white disabled:opacity-60"
        disabled={requested || busy} onClick={async () => {
          setBusy(true);
          setError('');
          try { await onSave({ action: 'join_request' }, 'Join request sent'); }
          catch (err) { setError((err as Error).message); }
          finally { setBusy(false); }
        }}>{requested ? 'Join request pending' : 'Request to join'}</button>
      {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
    </div>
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
function KaLinkRoomCard({ data, onSave }: { data: DepartmentDetail; onSave: (b: Record<string, unknown>, done?: string) => Promise<void> }) {
  const d = data.department;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [copied, setCopied] = useState(false);
  const room = data.kaLinkRoom;
  const leads = Boolean(data.canInviteToKaLink || data.canCreateKaLinkRoom);
  if (!d.isActive || (!room && !data.canCreateKaLinkRoom)) return null;

  const createRoom = async () => {
    setBusy(true);
    setErr('');
    try {
      await onSave({ action: 'create_ka_link_room', id: d.id }, 'Ka Link room created');
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const createInvite = async (scope: 'room' | 'call') => {
    setBusy(true);
    setErr('');
    setInviteLink('');
    setCopied(false);
    try {
      const result = await departmentsApi.createKaLinkInvite(d.id, scope);
      setInviteLink(`${CHAT_ORIGIN}/ministry-invite?k=${encodeURIComponent(result.invite)}`);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
    } catch {
      /* the field is selectable */
    }
  };
  const roomUrl = room ? `${CHAT_ORIGIN}/#/community/chat?channel=${encodeURIComponent(room.channelId)}` : '';

  return (
    <div className="mb-5">
      <Card title="Ka Link" icon={<Phone size={18} className="text-[#b8862f]" />}>
        {room ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              <b className="text-[#0d1a14]">{room.name}</b> is {d.name}’s private Ka Link room. Every member of this department gets in
              automatically; anyone removed from the department loses access. Other members of the church can’t see or join it.
            </p>
            <p className="text-sm text-gray-600">
              {leads
                ? 'You can start calls in this room. Members can join as soon as a call is live, and they get a notification when it starts.'
                : 'The Head or Assistant Head starts calls. You’ll get a notification when a call starts and can join from Ka Link → Ministries.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <a href={roomUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0f3d2c] px-5 text-sm font-bold text-white">
                <Phone size={16} /> Open in Ka Link
              </a>
              {data.canInviteToKaLink && (
                <>
                  <button type="button" disabled={busy} onClick={() => void createInvite('call')} className="min-h-[44px] rounded-xl border border-gray-200 px-4 text-sm font-bold disabled:opacity-40">Invite to live call</button>
                  <button type="button" disabled={busy} onClick={() => void createInvite('room')} className="min-h-[44px] rounded-xl border border-gray-200 px-4 text-sm font-bold disabled:opacity-40">Invite link to room</button>
                </>
              )}
            </div>
            {data.canInviteToKaLink && (
              <p className="text-xs text-gray-500">
                Invitation links only work for members of {d.name}. A live-call link lasts 15 minutes; a room link lasts 24 hours.
                {data.me.isStructureAdmin ? ' Links you create as an admin can also let in someone outside the department.' : ' To bring in someone from outside, add them to the department or ask church leadership.'}
              </p>
            )}
            {inviteLink && (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input readOnly aria-label="Invitation link" value={inviteLink} onFocus={(e) => e.currentTarget.select()} className="min-h-[44px] w-full rounded-xl border border-gray-200 px-3 text-base" />
                <button type="button" onClick={() => void copy()} className="min-h-[44px] shrink-0 rounded-xl border border-gray-200 px-4 text-sm font-bold">{copied ? 'Copied' : 'Copy link'}</button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              {d.name} doesn’t have a Ka Link room yet. Create one and every member of the department gets in automatically. Only you, the Assistant Head and church leadership can start calls there.
            </p>
            <button type="button" disabled={busy} onClick={() => void createRoom()} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0f3d2c] px-5 text-sm font-bold text-white disabled:opacity-40">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Phone size={16} />} Create Ka Link room
            </button>
          </div>
        )}
        {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      </Card>
    </div>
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
