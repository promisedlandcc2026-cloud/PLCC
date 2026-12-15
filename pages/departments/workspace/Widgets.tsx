/**
 * Department workspace cards (Dec 12 2026). Every card reads the department's live data, already
 * trimmed by the server to what this viewer may see — nothing here is made up. Content cards
 * (text, checklist, links, verse) hold only what a leader typed, and are changed in place by the
 * people the card's "Who can edit" allows.
 */
import React, { useState } from 'react';
import { Check, ExternalLink, Loader2, Pencil, Phone, Plus, Trash2, X } from 'lucide-react';
import { CHAT_ORIGIN } from '../../../lib/awcOne';
import { LinkifiedText } from '../../../components/common/AnnouncementLinks';
import {
  DEPT_ROLE_LABELS,
  departmentsApi,
  fmtDay,
  fmtTime,
  pct,
  type DepartmentDetail,
  type DeptRole,
} from '../../../lib/departments';
import {
  ACTION_INFO,
  ICONS,
  METRIC_LABELS,
  WIDGET_INFO,
  canEditWidget,
  embedSrc,
  newId,
  widgetName,
  type ChecklistItem,
  type LinkItem,
  type StatMetric,
  type WidgetStyle,
  type WorkspaceViewer,
  type WorkspaceWidget,
} from '../../../lib/workspace';

export type SaveFn = (body: Record<string, unknown>, done?: string) => Promise<void>;

export type WidgetEnv = {
  data: DepartmentDetail;
  accent: string;
  viewer: WorkspaceViewer;
  onSave: SaveFn;
  /** Change a content card in place (checklist ticks, text…). */
  onContent: (widgetId: string, patch: Record<string, unknown>) => Promise<void>;
  onOpen: (tab: string) => void;
  canOpen: (tab: string) => boolean;
  /** Customize mode: show every card (with hints) and no in-place editing. */
  editing: boolean;
};

const ROLE_STYLE: Record<DeptRole, string> = {
  HEAD: 'bg-[#b8862f]/15 text-[#7a5c1e]',
  ASSISTANT_HEAD: 'bg-[#0f3d2c]/10 text-[#0f3d2c]',
  SECRETARY: 'bg-sky-50 text-sky-700',
  TREASURER: 'bg-emerald-50 text-emerald-700',
  MEMBER: 'bg-gray-100 text-gray-600',
};

const CARD: Record<WidgetStyle, string> = {
  default: 'bg-white border border-[#ebe6d8] shadow-[0_1px_3px_rgba(13,26,20,0.06)]',
  elevated: 'bg-white border border-transparent shadow-[0_12px_32px_-14px_rgba(13,26,20,0.28)]',
  outline: 'bg-white border-2 border-[#e2dbc6]',
  minimal: 'bg-white/55 border border-transparent',
  accent: 'border border-transparent text-white shadow-[0_12px_32px_-14px_rgba(13,26,20,0.45)]',
};

export const hint = (t: string, light = false) => <p className={`text-sm ${light ? 'text-white/70' : 'text-gray-400'}`}>{t}</p>;

/** Should this card be drawn at all for this viewer (outside Customize)? */
export function widgetHasContent(w: WorkspaceWidget, env: Pick<WidgetEnv, 'data' | 'viewer' | 'canOpen'>): boolean {
  const { data } = env;
  const d = data.department;
  const editable = canEditWidget(w, env.viewer);
  switch (w.type) {
    case 'text': return Boolean(w.config.body) || editable;
    case 'checklist': return Boolean(w.config.items?.length) || editable;
    case 'resources': return Boolean(w.config.links?.length) || editable;
    case 'scripture': return Boolean(w.config.text) || editable;
    case 'embed': return Boolean(embedSrc(w.config.url));
    case 'members': return data.memberCount > 0;
    case 'ka_link': return d.isActive && Boolean(data.kaLinkRoom || data.canCreateKaLinkRoom);
    case 'schedule': return Array.isArray(data.shifts);
    case 'announcements': return Array.isArray(data.announcements);
    case 'reports': return Array.isArray(data.reports);
    case 'approvals': return pendingItems(data).length > 0 || Boolean(data.activities && (data.can['activities.plan'] || data.me.isOversight));
    case 'upcoming': return Boolean(data.activities || data.publishedActivities?.length);
    case 'quick_actions': return availableActions(w, env).length > 0 || Boolean(w.config.links?.length);
    case 'stats': return statTiles(w.config.metrics || [], data).length > 0;
    default: return true;
  }
}

export function WidgetCard({ w, accent, style, children, toolbar, dim }: { w: WorkspaceWidget; accent: string; style: WidgetStyle; children: React.ReactNode; toolbar?: React.ReactNode; dim?: boolean }) {
  const Icon = (w.icon && ICONS[w.icon]) || WIDGET_INFO[w.type].icon;
  const light = style === 'accent';
  return (
    <section
      className={`relative h-full min-w-0 rounded-[22px] p-5 transition-shadow ${CARD[style]} ${dim ? 'opacity-55' : ''}`}
      style={light ? { background: `linear-gradient(145deg, ${accent}, ${accent}e6)` } : undefined}
      aria-label={widgetName(w)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={`flex items-center gap-2.5 text-[17px] font-black leading-tight ${light ? 'text-white' : 'text-[#0d1a14]'}`}>
            <Icon size={20} className={`shrink-0 ${light ? 'text-[#f1d98a]' : 'text-[#b8862f]'}`} aria-hidden />
            <span className="truncate">{widgetName(w)}</span>
          </h2>
          {w.description ? <p className={`mt-1 text-xs ${light ? 'text-white/75' : 'text-gray-500'}`}>{w.description}</p> : null}
        </div>
        {toolbar}
      </div>
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

export function cardStyleOf(w: WorkspaceWidget, themeStyle: WidgetStyle): WidgetStyle {
  return w.style || themeStyle;
}

/** The inside of a card. */
export function WidgetBody({ w, env, style }: { w: WorkspaceWidget; env: WidgetEnv; style: WidgetStyle }) {
  const light = style === 'accent';
  switch (w.type) {
    case 'mission': return <MissionBody env={env} light={light} />;
    case 'responsibilities':
    case 'accountability':
    case 'core_values': return <ListBody kind={w.type} env={env} light={light} />;
    case 'leadership': return <LeadershipBody env={env} light={light} />;
    case 'members': return <MembersBody w={w} env={env} light={light} />;
    case 'quick_actions': return <QuickActionsBody w={w} env={env} light={light} />;
    case 'stats': return <StatsBody w={w} env={env} light={light} />;
    case 'text': return <TextBody w={w} env={env} light={light} />;
    case 'checklist': return <ChecklistBody w={w} env={env} light={light} />;
    case 'resources': return <ResourcesBody w={w} env={env} light={light} />;
    case 'scripture': return <ScriptureBody w={w} env={env} light={light} />;
    case 'schedule': return <ScheduleBody w={w} env={env} light={light} />;
    case 'upcoming': return <UpcomingBody w={w} env={env} light={light} />;
    case 'announcements': return <AnnouncementsBody w={w} env={env} light={light} />;
    case 'reports': return <ReportsBody w={w} env={env} light={light} />;
    case 'approvals': return <ApprovalsBody env={env} light={light} />;
    case 'ka_link': return <KaLinkBody env={env} light={light} />;
    case 'embed': return <EmbedBody w={w} env={env} light={light} />;
    default: return null;
  }
}

/* ------------------------------------------------------------------ bits */

function TextButton({ onClick, children, light }: { onClick: () => void; children: React.ReactNode; light?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-bold ${light ? 'bg-white/15 text-white' : 'bg-[#f3ead2] text-[#5c4413] hover:bg-[#eedfb8]'}`}>
      {children}
    </button>
  );
}

function SmallEdit({ onClick, label, light }: { onClick: () => void; label: string; light?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${light ? 'text-white/80 hover:bg-white/10' : 'text-gray-500 hover:bg-gray-100'}`}>
      <Pencil size={15} aria-hidden />
    </button>
  );
}

function EditActions({ busy, onCancel, onSave }: { busy: boolean; onCancel: () => void; onSave: () => void }) {
  return (
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" onClick={onCancel} className="min-h-[40px] rounded-xl bg-gray-100 px-4 text-sm font-bold text-gray-700">Cancel</button>
      <button type="button" disabled={busy} onClick={onSave} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0f3d2c] px-4 text-sm font-bold text-white disabled:opacity-50">
        {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null} Save
      </button>
    </div>
  );
}

function useBusy() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return { busy, err, run };
}

function Err({ text }: { text: string }) {
  return text ? <p role="alert" className="mt-2 text-sm text-red-700">{text}</p> : null;
}

export function Avatar({ name, color }: { name: string; color: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('');
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black text-white" style={{ background: color }}>{initials || '?'}</span>;
}

/* ------------------------------------------------- department profile cards */

function MissionBody({ env, light }: { env: WidgetEnv; light: boolean }) {
  const d = env.data.department;
  const canEdit = env.data.can['profile.edit'] && !env.editing;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(d.mission);
  const { busy, err, run } = useBusy();
  if (editing) {
    return (
      <div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={600} rows={4} aria-label="Mission" className="w-full rounded-xl border border-gray-200 p-3 text-base text-[#0d1a14]" />
        <Err text={err} />
        <EditActions busy={busy} onCancel={() => { setText(d.mission); setEditing(false); }} onSave={() => void run(async () => { await env.onSave({ action: 'update', mission: text }, 'Mission saved'); setEditing(false); })} />
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">{d.mission ? <p className={`leading-relaxed ${light ? 'text-white/90' : 'text-gray-700'}`}>{d.mission}</p> : hint('No mission written yet.', light)}</div>
      {canEdit ? <SmallEdit onClick={() => { setText(d.mission); setEditing(true); }} label="Edit mission" light={light} /> : null}
    </div>
  );
}

const LIST_FIELD = {
  responsibilities: { key: 'responsibilities', empty: 'No responsibilities listed yet.', placeholder: 'What this department is responsible for' },
  accountability: { key: 'accountability', empty: 'No accountability requirements yet.', placeholder: 'What this department must report or keep' },
  core_values: { key: 'coreValues', empty: 'No core values yet.', placeholder: 'e.g. Faithfulness' },
} as const;

function ListBody({ kind, env, light }: { kind: 'responsibilities' | 'accountability' | 'core_values'; env: WidgetEnv; light: boolean }) {
  const d = env.data.department;
  const f = LIST_FIELD[kind];
  const items: string[] = kind === 'core_values' ? d.coreValues : d[kind];
  const canEdit = env.data.can['profile.edit'] && !env.editing;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const { busy, err, run } = useBusy();
  if (editing) {
    return (
      <div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={Math.max(4, items.length + 1)} placeholder={f.placeholder} aria-label={f.placeholder} className="w-full rounded-xl border border-gray-200 p-3 text-base text-[#0d1a14]" />
        <p className="mt-1 text-xs text-gray-400">One per line · up to 15</p>
        <Err text={err} />
        <EditActions busy={busy} onCancel={() => setEditing(false)} onSave={() => void run(async () => {
          await env.onSave({ action: 'update', [f.key]: text.split('\n').map((s) => s.trim()).filter(Boolean) }, 'Saved');
          setEditing(false);
        })} />
      </div>
    );
  }
  const edit = canEdit ? <SmallEdit onClick={() => { setText(items.join('\n')); setEditing(true); }} label={`Edit ${kind.replace('_', ' ')}`} light={light} /> : null;
  if (!items.length) return <div className="flex items-start gap-2"><div className="flex-1">{hint(f.empty, light)}</div>{edit}</div>;
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {kind === 'core_values' ? (
          <div className="flex flex-wrap gap-2">
            {items.map((v, i) => <span key={i} className={`rounded-full px-3.5 py-1.5 text-sm font-bold ${light ? 'bg-white/15 text-white' : 'bg-[#f3eedf] text-[#3d3320]'}`}>{v}</span>)}
          </div>
        ) : kind === 'responsibilities' ? (
          <ol className="space-y-2.5">
            {items.map((r, i) => (
              <li key={i} className={`flex gap-3 text-[15px] ${light ? 'text-white/90' : 'text-gray-700'}`}>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black text-white" style={{ background: light ? 'rgba(255,255,255,.2)' : env.accent }}>{i + 1}</span>
                <span className="pt-0.5">{r}</span>
              </li>
            ))}
          </ol>
        ) : (
          <ul className="space-y-2.5">
            {items.map((r, i) => (
              <li key={i} className={`flex gap-3 text-[15px] ${light ? 'text-white/90' : 'text-gray-700'}`}>
                <Check size={18} className={`mt-0.5 shrink-0 ${light ? 'text-[#f1d98a]' : 'text-emerald-600'}`} aria-hidden />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {edit}
    </div>
  );
}

function LeadershipBody({ env, light }: { env: WidgetEnv; light: boolean }) {
  const { data } = env;
  const canAdd = !env.editing && data.can['members.manage'] && env.canOpen('members');
  return (
    <div>
      {data.leadership.length ? (
        <ul className={`divide-y ${light ? 'divide-white/10' : 'divide-gray-100'}`}>
          {data.leadership.map((l) => (
            <li key={l.userId} className="flex items-center gap-3 py-2.5">
              <Avatar name={l.name} color={env.accent} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-bold ${light ? 'text-white' : 'text-[#0d1a14]'}`}>{l.name}</span>
                {l.title ? <span className={`block truncate text-xs ${light ? 'text-white/70' : 'text-gray-400'}`}>{l.title}</span> : null}
              </span>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${ROLE_STYLE[l.deptRole]}`}>{DEPT_ROLE_LABELS[l.deptRole]}</span>
            </li>
          ))}
        </ul>
      ) : hint(data.me.isStructureAdmin ? 'No leaders yet. Add a Head from the People tab.' : 'No leaders assigned yet.', light)}
      {canAdd ? <TextButton onClick={() => env.onOpen('members')} light={light}><Plus size={15} aria-hidden /> Add leader</TextButton> : null}
    </div>
  );
}

function MembersBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const { data } = env;
  const list = data.members;
  const n = w.config.limit || 8;
  if (!list) {
    return <p className={`text-sm ${light ? 'text-white/80' : 'text-gray-600'}`}><b className="text-2xl font-black" style={{ color: light ? '#fff' : env.accent }}>{data.memberCount}</b> {data.memberCount === 1 ? 'person serves' : 'people serve'} in {data.department.name}.</p>;
  }
  const shown = [...list].sort((a, b) => a.name.localeCompare(b.name)).slice(0, n);
  return (
    <div>
      <ul className="space-y-2">
        {shown.map((m) => (
          <li key={m.userId} className="flex items-center gap-3">
            <Avatar name={m.name} color={env.accent} />
            <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${light ? 'text-white' : 'text-[#0d1a14]'}`}>{m.name}</span>
            {m.deptRole !== 'MEMBER' ? <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${ROLE_STYLE[m.deptRole]}`}>{DEPT_ROLE_LABELS[m.deptRole]}</span> : null}
          </li>
        ))}
      </ul>
      {list.length > n && env.canOpen('members') && !env.editing ? <TextButton onClick={() => env.onOpen('members')} light={light}>All {list.length} people →</TextButton> : null}
    </div>
  );
}

/* --------------------------------------------------------------- actions */

function availableActions(w: WorkspaceWidget, env: Pick<WidgetEnv, 'data' | 'canOpen'>) {
  const { data } = env;
  return (w.config.actions || []).filter((a) => {
    const info = ACTION_INFO[a];
    if (a === 'popup') return Boolean(data.canInviteToKaLink || data.canCreateKaLinkRoom);
    if (a === 'ka_link') return Boolean(data.kaLinkRoom);
    if (a === 'members') return env.canOpen('members') && data.can['members.manage'];
    if (a === 'activities') return env.canOpen('activities') && (data.can['activities.plan'] || data.me.isOversight);
    if (a === 'attendance') return env.canOpen('attendance') && (data.can['attendance.record'] || data.me.isOversight);
    if (a === 'communication') return env.canOpen('communication') && data.can['communication.post'];
    if (a === 'reports') return env.canOpen('reports') && data.can['reports.submit'];
    if (a === 'requisitions') return env.canOpen('requisitions') && data.can['requisitions.create'];
    return Boolean(info.tab && env.canOpen(info.tab));
  });
}

function QuickActionsBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const acts = availableActions(w, env);
  const links = w.config.links || [];
  const tile = `flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-center text-[13px] font-bold leading-tight transition-colors ${light ? 'border border-white/15 bg-white/[0.08] text-white hover:bg-white/[0.16]' : 'border border-[#ebe6d8] bg-[#faf8f2] text-[#0d1a14] hover:bg-[#f3eedf]'}`;
  if (!acts.length && !links.length) return hint(env.editing ? 'None of these actions are available to you. Other people may still see some.' : 'No actions yet.', light);
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(104px, 1fr))' }}>
      {acts.map((a) => {
        const info = ACTION_INFO[a];
        const Icon = info.icon;
        const inner = <><Icon size={22} aria-hidden className={light ? 'text-white' : 'text-[#0f3d2c]'} /><span>{info.label}</span></>;
        if (a === 'popup') return <a key={a} href="#/departments/pop-ups" className={tile}>{inner}</a>;
        if (a === 'ka_link' && env.data.kaLinkRoom) {
          return <a key={a} href={`${CHAT_ORIGIN}/community/chat/${encodeURIComponent(env.data.kaLinkRoom.channelId)}?tab=ministries`} target="_blank" rel="noreferrer" className={tile}>{inner}</a>;
        }
        return <button key={a} type="button" disabled={env.editing} onClick={() => info.tab && env.onOpen(info.tab)} className={tile}>{inner}</button>;
      })}
      {links.map((l, i) => (
        <a key={`l${i}`} href={l.url} target="_blank" rel="noopener noreferrer" className={tile}>
          <ExternalLink size={22} aria-hidden className={light ? 'text-white' : 'text-[#0f3d2c]'} /><span className="line-clamp-2">{l.label}</span>
        </a>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ stats */

function pendingItems(data: DepartmentDetail): { id: string; title: string; kind: 'activity' | 'requisition'; tab: string; when: string }[] {
  const acts = (data.activities || []).filter((a) => a.status === 'PENDING').map((a) => ({ id: a.id, title: a.title, kind: 'activity' as const, tab: 'activities', when: a.startsAt }));
  const reqs = (data.requisitions || []).filter((r) => r.status.startsWith('PENDING')).map((r) => ({ id: r.id, title: r.title, kind: 'requisition' as const, tab: 'requisitions', when: r.createdAt }));
  return [...acts, ...reqs];
}

function statTiles(metrics: StatMetric[], data: DepartmentDetail): { key: StatMetric; value: string }[] {
  const now = Date.now();
  const out: { key: StatMetric; value: string }[] = [];
  for (const m of metrics) {
    let v: string | null = null;
    if (m === 'people') v = String(data.memberCount);
    if (m === 'leaders') v = String(data.leadership.length);
    if (m === 'upcoming' && data.activities) v = String(data.activities.filter((a) => a.status === 'APPROVED' && +new Date(a.endsAt || a.startsAt) >= now).length);
    if (m === 'attendance') {
      const r = data.performance?.attendanceRate ?? data.myAttendance?.rate ?? null;
      v = r == null ? null : pct(r);
    }
    if (m === 'shifts' && data.shifts) v = String(data.shifts.filter((s) => { const t = +new Date(s.startsAt); return t >= now && t < now + 7 * 86400_000; }).length);
    if (m === 'pending' && (data.activities || data.requisitions) && (data.can['activities.plan'] || data.can['finance.view'] || data.me.isOversight)) v = String(pendingItems(data).length);
    if (m === 'reports_due' && data.reports) v = String(data.reports.filter((r) => r.status === 'SUBMITTED').length);
    if (m === 'announcements' && data.announcements) v = String(data.announcements.length);
    if (v !== null) out.push({ key: m, value: v });
  }
  return out;
}

function StatsBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const tiles = statTiles(w.config.metrics || [], env.data);
  if (!tiles.length) return hint(env.editing ? 'None of the chosen counts are available to you.' : 'Nothing to count yet.', light);
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(96px,1fr))]">
      {tiles.map((t) => (
        <div key={t.key} className={`rounded-2xl px-3 py-3 text-center ${light ? 'bg-white/10' : 'border border-[#ebe6d8] bg-[#faf8f2]'}`}>
          <div className="text-[28px] font-black leading-none" style={{ color: light ? '#fff' : env.accent }}>{t.value}</div>
          <div className={`mt-1.5 text-[11px] font-bold ${light ? 'text-white/75' : 'text-gray-500'}`}>{METRIC_LABELS[t.key]}</div>
        </div>
      ))}
    </div>
  );
}

/* --------------------------------------------------------- content cards */

function TextBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const can = canEditWidget(w, env.viewer) && !env.editing;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(w.config.body || '');
  const { busy, err, run } = useBusy();
  if (editing) {
    return (
      <div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={4000} aria-label="Text" className="w-full rounded-xl border border-gray-200 p-3 text-base text-[#0d1a14]" />
        <Err text={err} />
        <EditActions busy={busy} onCancel={() => setEditing(false)} onSave={() => void run(async () => { await env.onContent(w.id, { body: text }); setEditing(false); })} />
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <div className={`min-w-0 flex-1 whitespace-pre-wrap text-[15px] leading-relaxed ${light ? 'text-white/90' : 'text-gray-700'}`}>
        {w.config.body ? <LinkifiedText text={w.config.body} /> : hint(env.editing ? 'Write this card’s text in its settings.' : 'Nothing written yet.', light)}
      </div>
      {can ? <SmallEdit onClick={() => { setText(w.config.body || ''); setEditing(true); }} label="Edit text" light={light} /> : null}
    </div>
  );
}

function ChecklistBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const can = canEditWidget(w, env.viewer) && !env.editing;
  const items = w.config.items || [];
  const [adding, setAdding] = useState('');
  const { busy, err, run } = useBusy();
  const save = (next: ChecklistItem[]) => run(() => env.onContent(w.id, { items: next }));
  const done = items.filter((i) => i.done).length;
  return (
    <div>
      {items.length ? (
        <>
          <div className={`mb-3 h-1.5 overflow-hidden rounded-full ${light ? 'bg-white/15' : 'bg-gray-100'}`} aria-hidden>
            <div className="h-full rounded-full transition-all" style={{ width: `${(done / items.length) * 100}%`, background: light ? '#f1d98a' : env.accent }} />
          </div>
          <ul className="space-y-1.5">
            {items.map((it) => (
              <li key={it.id} className="flex items-center gap-2">
                <label className={`flex min-h-[40px] flex-1 items-center gap-3 rounded-xl px-1 ${can ? 'cursor-pointer' : ''}`}>
                  <input type="checkbox" checked={it.done} disabled={!can || busy} onChange={() => void save(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))} className="h-5 w-5 shrink-0 rounded accent-[#0f3d2c]" />
                  <span className={`text-[15px] ${it.done ? 'line-through opacity-60' : ''} ${light ? 'text-white' : 'text-gray-700'}`}>{it.text}</span>
                </label>
                {can ? <button type="button" disabled={busy} onClick={() => void save(items.filter((x) => x.id !== it.id))} aria-label={`Remove ${it.text}`} className={`flex h-9 w-9 items-center justify-center rounded-full ${light ? 'text-white/60 hover:bg-white/10' : 'text-gray-400 hover:bg-red-50 hover:text-red-600'}`}><X size={15} aria-hidden /></button> : null}
              </li>
            ))}
          </ul>
        </>
      ) : hint(can ? 'No items yet — add the first one below.' : 'No items yet.', light)}
      {can && items.length < 40 ? (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = adding.trim(); if (!t) return; void save([...items, { id: newId('item'), text: t.slice(0, 200), done: false }]).then(() => setAdding('')); }}>
          <input value={adding} onChange={(e) => setAdding(e.target.value)} maxLength={200} placeholder="Add an item" aria-label="New checklist item" className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-gray-200 px-3 text-base text-[#0d1a14]" />
          <button type="submit" disabled={busy || !adding.trim()} className="inline-flex min-h-[40px] items-center rounded-xl bg-[#0f3d2c] px-3 text-sm font-bold text-white disabled:opacity-40"><Plus size={16} aria-label="Add" /></button>
        </form>
      ) : null}
      <Err text={err} />
    </div>
  );
}

function ResourcesBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const can = canEditWidget(w, env.viewer) && !env.editing;
  const links = w.config.links || [];
  const [adding, setAdding] = useState<LinkItem | null>(null);
  const { busy, err, run } = useBusy();
  const save = (next: LinkItem[]) => run(() => env.onContent(w.id, { links: next }));
  return (
    <div>
      {links.length ? (
        <ul className="space-y-2">
          {links.map((l, i) => (
            <li key={i} className="flex items-center gap-2">
              <a href={l.url} target="_blank" rel="noopener noreferrer" className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-sm font-bold ${light ? 'bg-white/10 text-white hover:bg-white/15' : 'border border-[#ebe6d8] text-[#0d1a14] hover:bg-[#faf8f2]'}`}>
                <span className="min-w-0 flex-1 truncate">{l.label}</span>
                <ExternalLink size={14} className="shrink-0 opacity-50" aria-hidden />
              </a>
              {can ? <button type="button" disabled={busy} onClick={() => void save(links.filter((_, k) => k !== i))} aria-label={`Remove ${l.label}`} className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} aria-hidden /></button> : null}
            </li>
          ))}
        </ul>
      ) : hint(env.editing ? 'Add links in this card’s settings.' : 'No links yet.', light)}
      {can && !adding && links.length < 12 ? <TextButton onClick={() => setAdding({ label: '', url: 'https://' })} light={light}><Plus size={15} aria-hidden /> Add link</TextButton> : null}
      {adding ? (
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void save([...links, { label: adding.label.trim(), url: adding.url.trim() }]).then(() => setAdding(null)); }}>
          <input value={adding.label} onChange={(e) => setAdding({ ...adding, label: e.target.value })} maxLength={60} placeholder="Name, e.g. Service order" aria-label="Link name" className="min-h-[40px] w-full rounded-xl border border-gray-200 px-3 text-base text-[#0d1a14]" />
          <input value={adding.url} onChange={(e) => setAdding({ ...adding, url: e.target.value })} maxLength={500} inputMode="url" aria-label="Link address" className="min-h-[40px] w-full rounded-xl border border-gray-200 px-3 text-base text-[#0d1a14]" />
          <EditActions busy={busy} onCancel={() => setAdding(null)} onSave={() => void save([...links, { label: adding.label.trim(), url: adding.url.trim() }]).then(() => setAdding(null))} />
        </form>
      ) : null}
      <Err text={err} />
    </div>
  );
}

function ScriptureBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const can = canEditWidget(w, env.viewer) && !env.editing;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(w.config.text || '');
  const [ref, setRef] = useState(w.config.reference || '');
  const { busy, err, run } = useBusy();
  if (editing) {
    return (
      <div className="space-y-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1000} aria-label="Verse" className="w-full rounded-xl border border-gray-200 p-3 text-base text-[#0d1a14]" />
        <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} placeholder="e.g. Psalm 100:2 (KJV)" aria-label="Reference" className="min-h-[40px] w-full rounded-xl border border-gray-200 px-3 text-base text-[#0d1a14]" />
        <Err text={err} />
        <EditActions busy={busy} onCancel={() => setEditing(false)} onSave={() => void run(async () => { await env.onContent(w.id, { text, reference: ref }); setEditing(false); })} />
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {w.config.text ? (
          <blockquote className="rounded-2xl p-4 text-white" style={{ background: light ? 'rgba(255,255,255,.1)' : env.accent }}>
            <p className="leading-relaxed">“{w.config.text}”</p>
            {w.config.reference ? <p className="mt-2 text-xs font-black text-[#f1d98a]">{w.config.reference}</p> : null}
          </blockquote>
        ) : hint('No verse yet.', light)}
      </div>
      {can ? <SmallEdit onClick={() => { setText(w.config.text || ''); setRef(w.config.reference || ''); setEditing(true); }} label="Edit verse" light={light} /> : null}
    </div>
  );
}

/* --------------------------------------------------------- activity cards */

function SeeAll({ env, tab, label, light }: { env: WidgetEnv; tab: string; label: string; light: boolean }) {
  if (env.editing || !env.canOpen(tab)) return null;
  return <TextButton onClick={() => env.onOpen(tab)} light={light}>{label} →</TextButton>;
}

function ScheduleBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const shifts = env.data.shifts;
  if (!shifts) return hint('The team rota is for the department’s own people.', light);
  const now = Date.now();
  const next = shifts.filter((s) => +new Date(s.endsAt || s.startsAt) >= now).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)).slice(0, w.config.limit || 3);
  return (
    <div>
      {next.length ? (
        <ul className="space-y-2.5">
          {next.map((s) => {
            const people = s.people.filter((p) => p.status !== 'DECLINED');
            const names = people.slice(0, 2).map((p) => p.name.split(/\s+/)[0]).join(', ');
            return (
              <li key={s.id} className="flex items-center gap-3">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: light ? '#f1d98a' : env.accent }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-bold ${light ? 'text-white' : 'text-[#0d1a14]'}`}>{s.title}</span>
                  <span className={`block truncate text-xs ${light ? 'text-white/70' : 'text-gray-500'}`}>{people.length ? `${names}${people.length > 2 ? ` +${people.length - 2}` : ''}` : `${s.slots} needed · no one yet`}</span>
                </span>
                <span className={`shrink-0 text-right text-xs font-semibold ${light ? 'text-white/80' : 'text-gray-600'}`}>{fmtDay(s.startsAt)}<br />{fmtTime(s.startsAt)}</span>
              </li>
            );
          })}
        </ul>
      ) : hint('No shifts coming up.', light)}
      <SeeAll env={env} tab="schedule" label="Full schedule" light={light} />
    </div>
  );
}

function UpcomingBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const { data } = env;
  const now = Date.now();
  const list = data.activities
    ? data.activities.filter((a) => a.status === 'APPROVED' && +new Date(a.endsAt || a.startsAt) >= now).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))
    : (data.publishedActivities || []);
  const shown = list.slice(0, w.config.limit || 3);
  const pending = (data.activities || []).filter((a) => a.status === 'PENDING' || a.status === 'REJECTED').length;
  return (
    <div>
      {shown.length ? (
        <ul className="space-y-3">
          {shown.map((a) => (
            <li key={a.id} className="flex gap-3">
              <span className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-center leading-none ${light ? 'bg-white/10 text-white' : 'bg-[#f3eedf] text-[#3d3320]'}`}>
                <span className="text-[10px] font-bold uppercase">{fmtDay(a.startsAt).split(' ')[2] || ''}</span>
                <span className="text-lg font-black">{fmtDay(a.startsAt).split(' ')[1] || ''}</span>
              </span>
              <span className="min-w-0">
                <span className={`block truncate text-sm font-bold ${light ? 'text-white' : 'text-[#0d1a14]'}`}>{a.title}</span>
                <span className={`block truncate text-xs ${light ? 'text-white/70' : 'text-gray-500'}`}>{fmtDay(a.startsAt)} · {fmtTime(a.startsAt)} EAT{a.location ? ` · ${a.location}` : ''}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : hint('No activities coming up.', light)}
      {pending && !env.editing && (data.can['activities.plan'] || data.me.isOversight) && env.canOpen('activities') ? (
        <button type="button" onClick={() => env.onOpen('activities')} className="mt-3 w-full rounded-xl bg-amber-50 px-3 py-2 text-left text-xs font-bold text-amber-800">{pending} waiting for approval or changes →</button>
      ) : null}
      <SeeAll env={env} tab="activities" label="All activities" light={light} />
    </div>
  );
}

function AnnouncementsBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const list = [...(env.data.announcements || [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, w.config.limit || 3);
  return (
    <div>
      {list.length ? (
        <ul className={`divide-y ${light ? 'divide-white/10' : 'divide-gray-100'}`}>
          {list.map((a) => (
            <li key={a.id} className="py-2.5 first:pt-0">
              <button type="button" disabled={env.editing} onClick={() => env.onOpen('communication')} className="w-full text-left">
                <span className={`block truncate text-sm font-bold ${light ? 'text-white' : 'text-[#0d1a14]'}`}>{a.pinned ? '📌 ' : ''}{a.title}</span>
                <span className={`block text-xs ${light ? 'text-white/70' : 'text-gray-500'}`}>{fmtDay(a.createdAt)} · {a.createdByName}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : hint('No announcements yet.', light)}
      <SeeAll env={env} tab="communication" label="All announcements" light={light} />
    </div>
  );
}

const REPORT_STATUS: Record<string, string> = { SUBMITTED: 'In review', REVIEWED: 'Reviewed', RETURNED: 'Returned' };

function ReportsBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const list = [...(env.data.reports || [])].sort((a, b) => +new Date(b.submittedAt) - +new Date(a.submittedAt)).slice(0, w.config.limit || 3);
  return (
    <div>
      {list.length ? (
        <ul className="space-y-2.5">
          {list.map((r) => (
            <li key={r.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-bold ${light ? 'text-white' : 'text-[#0d1a14]'}`}>{r.title}</span>
                <span className={`block text-xs ${light ? 'text-white/70' : 'text-gray-500'}`}>{r.periodLabel} · {r.submittedByName}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${r.status === 'RETURNED' ? 'bg-amber-50 text-amber-800' : r.status === 'REVIEWED' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{REPORT_STATUS[r.status]}</span>
            </li>
          ))}
        </ul>
      ) : hint('No reports yet.', light)}
      <SeeAll env={env} tab="reports" label="All reports" light={light} />
    </div>
  );
}

function ApprovalsBody({ env, light }: { env: WidgetEnv; light: boolean }) {
  const items = pendingItems(env.data);
  return (
    <div>
      {items.length ? (
        <ul className="space-y-2">
          {items.slice(0, 5).map((it) => (
            <li key={`${it.kind}${it.id}`}>
              <button type="button" disabled={env.editing || !env.canOpen(it.tab)} onClick={() => env.onOpen(it.tab)} className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left ${light ? 'bg-white/10 text-white' : 'border border-[#ebe6d8] hover:bg-[#faf8f2]'}`}>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${it.kind === 'activity' ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-800'}`}>{it.kind === 'activity' ? 'Activity' : 'Money'}</span>
                <span className={`min-w-0 flex-1 truncate text-sm font-bold ${light ? '' : 'text-[#0d1a14]'}`}>{it.title}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : hint('Nothing is waiting for approval.', light)}
      {!env.editing && (env.data.me.isOversight || env.data.me.isFinance) ? <a href="#/departments/approvals" className={`mt-3 inline-flex min-h-[40px] items-center rounded-full px-4 text-sm font-bold ${light ? 'bg-white/15 text-white' : 'bg-[#f3ead2] text-[#5c4413]'}`}>All church approvals →</a> : null}
    </div>
  );
}

export function KaLinkBody({ env, light }: { env: WidgetEnv; light: boolean }) {
  const { data } = env;
  const d = data.department;
  const room = data.kaLinkRoom;
  const [inviteLink, setInviteLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [recipient, setRecipient] = useState('');
  const { busy, err, run } = useBusy();
  if (!d.isActive || (!room && !data.canCreateKaLinkRoom)) return hint('No Ka Link room yet. The Head or Assistant Head can create one.', light);
  const btn = `inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-40 ${light ? 'bg-white text-[#0d1a14]' : 'bg-[#0f3d2c] text-white'}`;
  const ghost = `min-h-[44px] rounded-xl border px-4 text-sm font-bold disabled:opacity-40 ${light ? 'border-white/30 text-white' : 'border-gray-200 text-[#0d1a14]'}`;
  if (!room) {
    return (
      <div className="space-y-3">
        <p className={`text-sm ${light ? 'text-white/85' : 'text-gray-600'}`}>Create {d.name}’s private room. Every member gets in automatically; only the Head, Assistant Head and church leadership start calls.</p>
        <button type="button" disabled={busy || env.editing} onClick={() => void run(() => env.onSave({ action: 'create_ka_link_room', id: d.id }, 'Ka Link room created'))} className={btn}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Phone size={16} aria-hidden />} Create Ka Link room
        </button>
        <Err text={err} />
      </div>
    );
  }
  const invite = (scope: 'room' | 'call') => run(async () => {
    setInviteLink('');
    setCopied(false);
    const result = await departmentsApi.createKaLinkInvite(d.id, scope, scope === 'call' ? recipient || undefined : undefined);
    setInviteLink(`${CHAT_ORIGIN}/ministry-invite?k=${encodeURIComponent(result.invite)}`);
  });
  return (
    <div className="space-y-3">
      <p className={`text-sm ${light ? 'text-white/85' : 'text-gray-600'}`}><b className={light ? 'text-white' : 'text-[#0d1a14]'}>{room.name}</b></p>
      <div className="flex flex-wrap gap-2">
        <a href={`${CHAT_ORIGIN}/community/chat/${encodeURIComponent(room.channelId)}?tab=ministries${data.canInviteToKaLink && !env.editing ? '&huddle=start' : ''}`} target="_blank" rel="noreferrer" className={btn}>
          <Phone size={16} aria-hidden /> {data.canInviteToKaLink && !env.editing ? 'Start Ka Link call' : 'Open in Ka Link'}
        </a>
        {data.canInviteToKaLink && !env.editing && (
          <button type="button" disabled={busy} onClick={() => void invite('room')} className={ghost}>Create room invite</button>
        )}
      </div>
      {data.canInviteToKaLink && !env.editing && (
        <div className="space-y-2">
          <p className={`text-xs ${light ? 'text-white/65' : 'text-gray-500'}`}>Once the call is live, choose a member and share their invitation link.</p>
          <label className="block text-sm font-semibold">
            Invite to live call
            <select value={recipient} disabled={busy} onChange={(e) => {
              setRecipient(e.target.value);
              setInviteLink('');
              setCopied(false);
            }} className="mt-1 block min-h-[44px] w-full rounded-xl border border-gray-200 bg-white px-3 text-[#0d1a14]">
              <option value="">Any department member with the link</option>
              {(data.members ?? []).filter((member) => member.userId !== data.me_id).map((member) => (
                <option key={member.userId} value={member.userId}>{member.name}</option>
              ))}
            </select>
          </label>
          <button type="button" disabled={busy} onClick={() => void invite('call')} className={ghost}>Create call invite</button>
        </div>
      )}
      {inviteLink ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input readOnly aria-label="Invitation link" value={inviteLink} onFocus={(e) => e.currentTarget.select()} className="min-h-[44px] w-full rounded-xl border border-gray-200 px-3 text-base text-[#0d1a14]" />
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(inviteLink).then(() => setCopied(true)).catch(() => undefined); }} className={ghost}>{copied ? 'Copied' : 'Copy'}</button>
        </div>
      ) : null}
      {data.canInviteToKaLink ? <p className={`text-xs ${light ? 'text-white/65' : 'text-gray-500'}`}>Call invites expire after 15 minutes or when the call ends. Room invites expire after 24 hours.</p> : null}
      <Err text={err} />
    </div>
  );
}

function EmbedBody({ w, env, light }: { w: WorkspaceWidget; env: WidgetEnv; light: boolean }) {
  const e = embedSrc(w.config.url);
  if (!e) return hint(env.editing ? 'Paste a YouTube, Vimeo, Spotify or Google (Calendar, Maps, Drive) link in this card’s settings.' : 'Nothing to show.', light);
  return (
    <div className="overflow-hidden rounded-2xl bg-black/5">
      <iframe
        src={e.src}
        title={widgetName(w)}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-forms"
        allow="encrypted-media; picture-in-picture; fullscreen"
        className="block w-full border-0"
        style={{ height: w.config.height || 360, pointerEvents: env.editing ? 'none' : undefined }}
      />
    </div>
  );
}
