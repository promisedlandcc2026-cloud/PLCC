/**
 * Department Overview sidebar (Dec 10 2026): each department picks, orders and configures its own
 * widgets. Heads and anyone with "Edit department profile" rights use Customize; everyone else sees
 * only the widgets meant for them (the server leaves out the rest).
 */
import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  CalendarDays,
  Clock,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Pencil,
  Plus,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { fmtDay, fmtTime, pct, type DepartmentDetail } from '../../lib/departments';
import {
  REPEATABLE_WIDGETS,
  SIDEBAR_LIMITS,
  SIDEBAR_TEMPLATES,
  SIDEBAR_WIDGET_TYPES,
  VISIBILITY_LABELS,
  WIDGET_INFO,
  canSeeWidget,
  effectiveSidebar,
  newWidgetId,
  widgetTitle,
  type SidebarVisibility,
  type SidebarWidget,
  type SidebarWidgetType,
} from '../../lib/departmentSidebar';

export type BuiltInWidget = 'coming_up' | 'core_values' | 'leadership';

const ICONS: Record<SidebarWidgetType, React.ReactNode> = {
  coming_up: <CalendarDays size={18} className="text-[#b8862f]" />,
  team_rota: <Clock size={18} className="text-[#b8862f]" />,
  at_a_glance: <BarChart3 size={18} className="text-[#b8862f]" />,
  core_values: <Crown size={18} className="text-[#b8862f]" />,
  leadership: <Users size={18} className="text-[#b8862f]" />,
  scripture: <BookOpen size={18} className="text-[#b8862f]" />,
  quick_links: <Link2 size={18} className="text-[#b8862f]" />,
  note: <StickyNote size={18} className="text-[#b8862f]" />,
};

const LEADER_ROLES = new Set(['HEAD', 'ASSISTANT_HEAD', 'SECRETARY', 'TREASURER']);

type Props = {
  data: DepartmentDetail;
  onSave: (body: Record<string, unknown>, done?: string) => Promise<void>;
  /** Opens another tab of the department, if this viewer has it. */
  onOpen: (tab: string) => void;
  canOpen: (tab: string) => boolean;
  /** Coming up, Core values and Leadership are drawn by the Overview (they have their own editing). */
  builtIn: (type: BuiltInWidget, title: string) => React.ReactNode;
};

export default function DepartmentSidebar({ data, onSave, onOpen, canOpen, builtIn }: Props) {
  const d = data.department;
  const canEdit = Boolean(data.can['profile.edit']);
  const viewer = {
    canEdit: false,
    isMember: data.amIMember,
    isLeader: (data.myRole !== null && LEADER_ROLES.has(data.myRole)) || data.me.isOversight || data.me.isStructureAdmin || Boolean(data.me.isFullRights),
  };
  const { widgets, isStarter } = effectiveSidebar(data.sidebar?.widgets, d.name);
  const [editing, setEditing] = useState(false);

  // Editors view the page as members would; hidden or restricted widgets show only while customizing.
  const shown = widgets.filter((w) => canSeeWidget(w, viewer));

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[11px] font-black uppercase tracking-[0.14em] text-gray-500 truncate">{editing ? 'Customize sidebar' : `${d.name} at a glance`}</h2>
        {canEdit && !editing ? (
          <button type="button" onClick={() => setEditing(true)} className="shrink-0 min-h-[40px] px-3 rounded-xl border border-gray-200 bg-white text-xs font-bold text-[#0f3d2c] flex items-center gap-1.5">
            <SlidersHorizontal size={14} aria-hidden /> Customize
          </button>
        ) : null}
      </div>

      {editing ? (
        <SidebarEditor
          data={data}
          initial={widgets}
          isStarter={isStarter}
          onCancel={() => setEditing(false)}
          onSave={async (next) => {
            await onSave({ action: 'set_sidebar', widgets: next }, next ? 'Sidebar saved' : 'Sidebar reset');
            setEditing(false);
          }}
        />
      ) : (
        <>
          {shown.map((w) => (
            <React.Fragment key={w.id}>
              <WidgetView w={w} data={data} canEdit={canEdit} onOpen={onOpen} canOpen={canOpen} builtIn={builtIn} />
            </React.Fragment>
          ))}
          {!shown.length ? <p className="rounded-2xl border border-dashed border-gray-200 p-4 text-sm text-gray-400">Nothing here yet.</p> : null}
        </>
      )}
    </div>
  );
}

function SideCard({ w, children, action }: { w: SidebarWidget; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-black text-[#0d1a14] min-w-0"><span className="shrink-0">{ICONS[w.type]}</span> <span className="truncate">{widgetTitle(w)}</span></h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function WidgetView({ w, data, canEdit, onOpen, canOpen, builtIn }: { w: SidebarWidget; data: DepartmentDetail; canEdit: boolean } & Pick<Props, 'onOpen' | 'canOpen' | 'builtIn'>) {
  const d = data.department;
  const hint = (t: string) => <p className="text-sm text-gray-400">{t}</p>;

  if (w.type === 'coming_up' || w.type === 'core_values' || w.type === 'leadership') return <>{builtIn(w.type, widgetTitle(w))}</>;

  if (w.type === 'team_rota') {
    if (!data.shifts) return null; // the rota is for the department's own people
    const now = Date.now();
    const next = data.shifts
      .filter((s) => +new Date(s.endsAt || s.startsAt) >= now)
      .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))
      .slice(0, 3);
    if (!next.length && !canEdit) return null;
    return (
      <SideCard w={w} action={canOpen('schedule') ? <button type="button" onClick={() => onOpen('schedule')} className="min-h-[36px] px-2 text-xs font-bold text-[#0f3d2c]">Schedule →</button> : null}>
        {next.length ? (
          <ul className="divide-y divide-gray-50">
            {next.map((s) => {
              const people = s.people.filter((p) => p.status !== 'DECLINED');
              const names = people.slice(0, 2).map((p) => p.name.split(/\s+/)[0]).join(', ');
              const more = people.length > 2 ? ` +${people.length - 2}` : '';
              return (
                <li key={s.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-sm text-[#0d1a14] truncate">{s.title}</span>
                    <span className="block text-xs text-gray-500 truncate">{people.length ? `${names}${more}` : `${s.slots} needed · no one yet`}</span>
                  </span>
                  <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: `${d.color}14`, color: d.color }}>
                    {fmtDay(s.startsAt)} · {fmtTime(s.startsAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : hint('No shifts coming up. Add them in the Schedule tab.')}
      </SideCard>
    );
  }

  if (w.type === 'at_a_glance') {
    const upcoming = (data.activities || []).filter((a) => a.status === 'APPROVED' && +new Date(a.endsAt || a.startsAt) >= Date.now()).length;
    const attendance = data.performance?.attendanceRate ?? data.myAttendance?.rate ?? null;
    const tiles: { label: string; value: string }[] = [
      { label: 'People', value: String(data.memberCount) },
      { label: 'Leaders', value: String(data.leadership.length) },
    ];
    if (attendance != null) tiles.push({ label: data.performance ? 'Attendance' : 'My attendance', value: pct(attendance) });
    if (data.activities) tiles.push({ label: 'Upcoming', value: String(upcoming) });
    return (
      <SideCard w={w}>
        <div className="grid grid-cols-2 gap-2.5">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-2xl bg-[#f7f6f2] px-3 py-3 text-center">
              <div className="text-2xl font-black" style={{ color: d.color }}>{t.value}</div>
              <div className="text-[11px] font-bold text-gray-500">{t.label}</div>
            </div>
          ))}
        </div>
      </SideCard>
    );
  }

  if (w.type === 'scripture') {
    if (!w.text && !canEdit) return null;
    return (
      <SideCard w={w}>
        {w.text ? (
          <blockquote className="rounded-2xl p-4 text-white" style={{ background: d.color }}>
            <p className="leading-relaxed">“{w.text}”</p>
            {w.reference ? <p className="mt-2 text-xs font-black text-[#f1d98a]">{w.reference}</p> : null}
          </blockquote>
        ) : hint('No verse yet. Add one with Customize.')}
      </SideCard>
    );
  }

  if (w.type === 'quick_links') {
    const links = w.links || [];
    if (!links.length && !canEdit) return null;
    return (
      <SideCard w={w}>
        {links.length ? (
          <ul className="space-y-2">
            {links.map((l, i) => (
              <li key={i}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 min-h-[44px] rounded-xl border border-gray-100 px-3 text-sm font-bold text-[#0d1a14] hover:bg-gray-50">
                  <span className="flex-1 min-w-0 truncate">{l.label}</span>
                  <ExternalLink size={14} className="shrink-0 text-gray-400" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        ) : hint('No links yet. Add some with Customize.')}
      </SideCard>
    );
  }

  if (w.type === 'note') {
    if (!w.text && !canEdit) return null;
    return <SideCard w={w}>{w.text ? <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{w.text}</p> : hint('Empty note. Write it with Customize.')}</SideCard>;
  }
  return null;
}

function SidebarEditor({ data, initial, isStarter, onCancel, onSave }: {
  data: DepartmentDetail;
  initial: SidebarWidget[];
  isStarter: boolean;
  onCancel: () => void;
  onSave: (widgets: SidebarWidget[] | null) => Promise<void>;
}) {
  const d = data.department;
  const [draft, setDraft] = useState<SidebarWidget[]>(() => initial.map((w) => ({ ...w, links: w.links ? w.links.map((l) => ({ ...l })) : w.links })));
  const [openId, setOpenId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const present = useMemo(() => new Set(draft.map((w) => w.type)), [draft]);
  const library = SIDEBAR_WIDGET_TYPES.filter((t) => REPEATABLE_WIDGETS.includes(t) || !present.has(t));

  const patch = (id: string, p: Partial<SidebarWidget>) => setDraft((list) => list.map((w) => (w.id === id ? { ...w, ...p } : w)));
  const move = (i: number, by: number) => setDraft((list) => {
    const next = [...list];
    const [item] = next.splice(i, 1);
    next.splice(i + by, 0, item);
    return next;
  });
  const add = (type: SidebarWidgetType) => {
    const w: SidebarWidget = { id: newWidgetId(type), type, visibility: 'everyone', ...(type === 'quick_links' ? { links: [{ label: '', url: '' }] } : {}) };
    setDraft((list) => [...list, w]);
    if (REPEATABLE_WIDGETS.includes(type)) setOpenId(w.id);
  };
  const applyTemplate = (key: string) => {
    const t = SIDEBAR_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    if (!window.confirm(`Replace this sidebar with the “${t.name}” layout? You can still change it before saving.`)) return;
    setDraft(t.build());
    setOpenId('');
  };

  const save = async (reset = false) => {
    setErr('');
    let out: SidebarWidget[] | null = null;
    if (!reset) {
      out = draft.map((w) => (w.type === 'quick_links' ? { ...w, links: (w.links || []).filter((l) => l.label.trim() || l.url.trim()) } : w));
      for (const w of out) {
        for (const l of w.links || []) {
          if (!l.label.trim() || !l.url.trim()) { setErr(`Each link in “${widgetTitle(w)}” needs a name and an address.`); setOpenId(w.id); return; }
          if (!/^https?:\/\//i.test(l.url.trim())) { setErr(`Links must start with https:// (check “${l.label}”).`); setOpenId(w.id); return; }
        }
      }
    }
    setBusy(true);
    try { await onSave(out); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  const input = 'mt-1 w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 text-base font-normal text-[#0d1a14]';

  return (
    <section className="rounded-3xl border-2 border-dashed border-[#0f3d2c]/25 bg-[#fffdf7] p-4 space-y-4">
      <p className="text-sm text-gray-600">Choose what shows here for <b>{d.name}</b>, in what order, and who can see each part. Other departments are not affected.</p>

      <label className="block text-xs font-bold text-gray-500">Start from a layout
        <select value="" onChange={(e) => applyTemplate(e.target.value)} className={`${input} text-sm font-bold`}>
          <option value="">Choose a layout…</option>
          {SIDEBAR_TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
        </select>
      </label>

      <ul className="space-y-2.5">
        {draft.map((w, i) => {
          const open = openId === w.id;
          return (
            <li key={w.id} className={`rounded-2xl border bg-white ${open ? 'border-[#0f3d2c]' : 'border-gray-200'} ${w.hidden ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-1.5 p-2">
                <div className="flex flex-col">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${widgetTitle(w)} up`} className="h-[22px] w-9 flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-25"><ArrowUp size={15} aria-hidden /></button>
                  <button type="button" disabled={i === draft.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${widgetTitle(w)} down`} className="h-[22px] w-9 flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-25"><ArrowDown size={15} aria-hidden /></button>
                </div>
                <span className="shrink-0">{ICONS[w.type]}</span>
                <button type="button" onClick={() => setOpenId(open ? '' : w.id)} className="flex-1 min-w-0 min-h-[44px] text-left">
                  <span className="block truncate text-sm font-black text-[#0d1a14]">{widgetTitle(w)}</span>
                  <span className="block truncate text-[11px] text-gray-500">{w.hidden ? 'Hidden' : VISIBILITY_LABELS[w.visibility]}</span>
                </button>
                <button type="button" onClick={() => patch(w.id, { hidden: !w.hidden })} aria-label={w.hidden ? `Show ${widgetTitle(w)}` : `Hide ${widgetTitle(w)}`} className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
                  {w.hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                </button>
                <button type="button" onClick={() => setOpenId(open ? '' : w.id)} aria-label={`Settings for ${widgetTitle(w)}`} aria-expanded={open} className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
                  <Pencil size={15} aria-hidden />
                </button>
                <button type="button" onClick={() => { setDraft((list) => list.filter((x) => x.id !== w.id)); if (open) setOpenId(''); }} aria-label={`Remove ${widgetTitle(w)}`} className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-red-600 hover:bg-red-50">
                  <Trash2 size={15} aria-hidden />
                </button>
              </div>
              {open ? (
                <div className="border-t border-gray-100 p-3 space-y-3">
                  <label className="block text-xs font-bold text-gray-500">Title
                    <input value={w.title || ''} maxLength={SIDEBAR_LIMITS.title} placeholder={WIDGET_INFO[w.type].name} onChange={(e) => patch(w.id, { title: e.target.value })} className={input} />
                  </label>
                  <label className="block text-xs font-bold text-gray-500">Who can see it
                    <select value={w.visibility} onChange={(e) => patch(w.id, { visibility: e.target.value as SidebarVisibility })} className={input}>
                      {(Object.keys(VISIBILITY_LABELS) as SidebarVisibility[]).map((v) => <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>)}
                    </select>
                  </label>
                  {w.type === 'scripture' ? (
                    <>
                      <label className="block text-xs font-bold text-gray-500">Verse
                        <textarea value={w.text || ''} maxLength={SIDEBAR_LIMITS.text} rows={3} onChange={(e) => patch(w.id, { text: e.target.value })} className={`${input} py-2`} />
                      </label>
                      <label className="block text-xs font-bold text-gray-500">Reference
                        <input value={w.reference || ''} maxLength={SIDEBAR_LIMITS.reference} placeholder="e.g. Ezekiel 22:30 (KJV)" onChange={(e) => patch(w.id, { reference: e.target.value })} className={input} />
                      </label>
                    </>
                  ) : null}
                  {w.type === 'note' ? (
                    <label className="block text-xs font-bold text-gray-500">Message
                      <textarea value={w.text || ''} maxLength={SIDEBAR_LIMITS.text} rows={4} onChange={(e) => patch(w.id, { text: e.target.value })} className={`${input} py-2`} />
                    </label>
                  ) : null}
                  {w.type === 'quick_links' ? (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-gray-500">Links</p>
                      {(w.links || []).map((l, li) => (
                        <div key={li} className="rounded-xl bg-[#f7f6f2] p-2 space-y-1.5">
                          <div className="flex gap-1.5">
                            <input value={l.label} maxLength={SIDEBAR_LIMITS.label} placeholder="Name, e.g. Prayer request form" aria-label="Link name" onChange={(e) => patch(w.id, { links: (w.links || []).map((x, xi) => (xi === li ? { ...x, label: e.target.value } : x)) })} className={`${input} mt-0`} />
                            <button type="button" onClick={() => patch(w.id, { links: (w.links || []).filter((_, xi) => xi !== li) })} aria-label="Remove link" className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center text-gray-500 hover:bg-white"><X size={15} aria-hidden /></button>
                          </div>
                          <input value={l.url} maxLength={SIDEBAR_LIMITS.url} placeholder="https://…" inputMode="url" aria-label="Link address" onChange={(e) => patch(w.id, { links: (w.links || []).map((x, xi) => (xi === li ? { ...x, url: e.target.value } : x)) })} className={`${input} mt-0`} />
                        </div>
                      ))}
                      {(w.links || []).length < SIDEBAR_LIMITS.links ? (
                        <button type="button" onClick={() => patch(w.id, { links: [...(w.links || []), { label: '', url: '' }] })} className="min-h-[40px] px-3 rounded-xl border border-gray-200 bg-white text-xs font-bold text-[#0f3d2c] flex items-center gap-1.5"><Plus size={14} aria-hidden /> Add link</button>
                      ) : null}
                    </div>
                  ) : null}
                  <p className="text-[11px] text-gray-400">{WIDGET_INFO[w.type].blurb}.</p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!draft.length ? <p className="text-sm text-gray-400">No widgets. Add some below.</p> : null}

      <div>
        <p className="text-xs font-bold text-gray-500 mb-2">Add a widget</p>
        <div className="grid gap-2">
          {library.map((t) => (
            <button key={t} type="button" onClick={() => add(t)} className="flex items-center gap-3 min-h-[48px] rounded-xl border border-gray-200 bg-white px-3 text-left">
              <span className="shrink-0">{ICONS[t]}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-[#0d1a14]">{WIDGET_INFO[t].name}</span>
                <span className="block truncate text-[11px] text-gray-500">{WIDGET_INFO[t].blurb}</span>
              </span>
              <Plus size={16} className="shrink-0 text-[#0f3d2c]" aria-hidden />
            </button>
          ))}
        </div>
      </div>

      {err ? <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => void save()} className="min-h-[44px] px-5 rounded-xl bg-[#0f3d2c] text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save sidebar'}</button>
        <button type="button" disabled={busy} onClick={onCancel} className="min-h-[44px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">Cancel</button>
        {!isStarter ? (
          <button type="button" disabled={busy} onClick={() => { if (window.confirm('Go back to the starter layout for this department?')) void save(true); }} className="ml-auto min-h-[44px] px-2 text-xs font-bold text-gray-500 underline">Reset</button>
        ) : null}
      </div>
    </section>
  );
}
