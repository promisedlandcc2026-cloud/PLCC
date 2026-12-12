/**
 * Department workspace — hero, tab bar and card grid (Dec 12 2026). Used by the department page and,
 * with edit chrome, by the Customize builder. The grid follows its own width (not the window), so
 * the builder's phone and tablet previews show exactly what those screens get.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, Eye, LayoutGrid, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DEPT_ROLE_LABELS, departmentsApi, type DepartmentDetail, type DepartmentSummary } from '../../../lib/departments';
import { DeptIcon } from '../DeptIcon';
import {
  ICONS,
  SIZE_SPAN,
  TAB_DEFAULT_LABELS,
  bannerImage,
  type WidgetSize,
  type WorkspaceConfig,
  type WorkspaceSection,
  type WorkspaceTabKey,
  type WorkspaceTheme,
  type WorkspaceWidget,
} from '../../../lib/workspace';
import { WidgetBody, WidgetCard, cardStyleOf, widgetHasContent, type WidgetEnv } from './Widgets';

/* ------------------------------------------------------------- measuring */

export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver((entries) => setW(entries[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Columns a card takes out of 12 at this grid width: wide = as set; medium = halves; narrow = one column. */
export function spanFor(size: WidgetSize, width: number): number {
  if (width >= 880) return SIZE_SPAN[size];
  if (width >= 560) return size === 'third' || size === 'half' ? 6 : 12;
  return 12;
}

export const GAP: Record<WorkspaceTheme['spacing'], number> = { compact: 12, comfortable: 20, spacious: 28 };

export function pageBackground(theme: WorkspaceTheme, accent: string): string {
  if (theme.background === 'white') return '#ffffff';
  if (theme.background === 'tint') return `linear-gradient(180deg, ${accent}12, ${accent}06 320px, #f7f6f2 720px)`;
  return '#f7f6f2';
}

/* ------------------------------------------------------------------ hero */

const POSITION = { top: 'center 20%', center: 'center 50%', bottom: 'center 85%' } as const;

export function WorkspaceHero({ data, theme, accent, actions, onBack, compact }: {
  data: DepartmentDetail;
  theme: WorkspaceTheme;
  accent: string;
  actions?: React.ReactNode;
  onBack?: () => void;
  compact?: boolean;
}) {
  const d = data.department;
  const img = bannerImage(theme);
  const [imgOk, setImgOk] = useState(true);
  useEffect(() => setImgOk(true), [img]);
  const head = data.leadership.find((l) => l.deptRole === 'HEAD');
  const Icon = theme.icon ? ICONS[theme.icon] : null;
  const gold = theme.banner.kind === 'preset' && theme.banner.preset === 'gold';
  const base = gold ? 'linear-gradient(135deg, #7a5c1e, #b8862f 60%, #d8b35a)' : `linear-gradient(135deg, ${accent}, ${accent}d9)`;
  return (
    // The picture is clipped to the rounded banner, but the banner itself is not, so the
    // department switcher's list can open past its bottom edge.
    <header className="relative z-20 rounded-[26px] text-white shadow-[0_18px_40px_-24px_rgba(13,26,20,0.7)]" style={{ background: base }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]">
        {img && imgOk ? (
          <img src={img} alt="" onError={() => setImgOk(false)} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: POSITION[theme.bannerPosition] }} />
        ) : null}
        {/* Keeps white text readable on any picture. */}
        <div className="absolute inset-0" style={{ background: img && imgOk ? 'linear-gradient(90deg, rgba(9,23,16,.86) 0%, rgba(9,23,16,.62) 45%, rgba(9,23,16,.12) 100%)' : 'radial-gradient(120% 120% at 100% 0%, rgba(241,217,138,.22), transparent 55%)' }} />
      </div>
      <div className={`relative px-5 sm:px-8 ${compact ? 'py-5' : 'py-6 sm:py-8'}`}>
        <div className="flex items-start justify-between gap-3">
          {onBack ? (
            <button type="button" onClick={onBack} className="flex min-h-[36px] shrink-0 items-center gap-2 whitespace-nowrap text-sm font-bold text-white/85 hover:text-white">
              <ArrowLeft size={16} aria-hidden /> <span className="hidden sm:inline">All departments</span><span className="sm:hidden">Departments</span>
            </button>
          ) : <span />}
          {actions}
        </div>
        <div className="mt-3 flex items-center gap-4 sm:gap-5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#e6c46c] to-[#b8862f] text-[#3b2a0a] shadow-lg sm:h-[72px] sm:w-[72px]">
            {Icon ? <Icon size={34} aria-hidden /> : <DeptIcon name={d.icon} size={34} />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-[28px] font-bold leading-tight tracking-tight sm:text-[40px]" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>{theme.title || d.name}</h1>
              {!d.isActive ? <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">Archived</span> : null}
            </div>
            {theme.subtitle ? <p className="mt-0.5 text-base text-white/90 sm:text-lg">{theme.subtitle}</p> : null}
          </div>
        </div>
        {!theme.subtitle && d.mission ? (
          <p className="mt-4 max-w-2xl border-l-[3px] border-[#e1b955] pl-3 text-sm text-white/85 line-clamp-2 sm:text-[15px]">{d.mission}</p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
          {data.myRole ? <span className="rounded-full bg-white px-3 py-1 text-[#0d1a14]">You: {DEPT_ROLE_LABELS[data.myRole]}{data.myCustomRole ? ` · ${data.myCustomRole.label}` : ''}</span> : null}
          {data.me.isOversight ? <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm"><ShieldCheck size={13} aria-hidden /> Oversight</span> : null}
          <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">{head ? `Head: ${head.name}` : 'No head yet'}</span>
          <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">{data.memberCount} {data.memberCount === 1 ? 'person' : 'people'}</span>
        </div>
      </div>
    </header>
  );
}

/** Jump straight to another department (loaded from the database, mine first). */
export function DepartmentSwitcher({ current }: { current: { id: string; name: string } }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<DepartmentSummary[] | null>(null);
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || list) return;
    departmentsApi.list().then((r) => setList(r.departments.filter((x) => x.isActive))).catch((e) => setErr((e as Error).message));
  }, [open, list]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const mine = (list || []).filter((x) => x.myRole);
  const rest = (list || []).filter((x) => !x.myRole);
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="listbox" className="inline-flex min-h-[40px] max-w-[170px] items-center gap-2 rounded-xl bg-white/15 sm:max-w-[240px] px-3 text-sm font-bold text-white backdrop-blur-sm hover:bg-white/25">
        <span className="truncate">{current.name}</span> <ChevronDown size={15} className="shrink-0" aria-hidden />
      </button>
      {open ? (
        <div role="listbox" aria-label="Departments" className="absolute right-0 z-50 mt-2 max-h-[min(70vh,520px)] w-[min(18rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-gray-100 bg-white p-2 text-[#0d1a14] shadow-2xl">
          {err ? <p className="p-3 text-sm text-red-700">{err}</p> : null}
          {!list && !err ? <p className="p-3 text-sm text-gray-400">Loading…</p> : null}
          {[['Your departments', mine], ['All departments', rest]].map(([label, items]) => (items as DepartmentSummary[]).length ? (
            <div key={label as string} className="mb-1">
              <p className="px-3 pb-1 pt-2 text-[10px] font-black uppercase tracking-[0.16em] text-gray-400">{label as string}</p>
              {(items as DepartmentSummary[]).map((x) => (
                <Link key={x.id} to={`/departments/${x.id}`} role="option" aria-selected={x.id === current.id} onClick={() => setOpen(false)} className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold ${x.id === current.id ? 'bg-[#f3eedf]' : 'hover:bg-gray-50'}`}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: x.color }}><DeptIcon name={x.icon} size={16} /></span>
                  <span className="min-w-0 flex-1 truncate">{x.name}</span>
                </Link>
              ))}
            </div>
          ) : null)}
          <Link to="/departments" onClick={() => setOpen(false)} className="mt-1 flex min-h-[44px] items-center justify-center rounded-xl border-t border-gray-100 text-sm font-bold text-[#0f3d2c]">See all departments</Link>
        </div>
      ) : null}
    </div>
  );
}

/** Customize: the internal workspace or the Discovery page (what visitors see), plus a visitor's-eye view. */
export function CustomizeMenu({ onWorkspace, onDiscovery, onPreview }: { onWorkspace: () => void; onDiscovery: () => void; onPreview: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const item = 'flex min-h-[48px] w-full items-start gap-3 rounded-xl px-3 py-2 text-left hover:bg-gray-50';
  const pick = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Customize" className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-bold text-[#0d1a14] shadow-sm hover:bg-[#fbf6e9] sm:px-3.5">
        <SlidersHorizontal size={15} aria-hidden /> <span className="hidden sm:inline">Customize</span> <ChevronDown size={14} className="hidden sm:block" aria-hidden />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-gray-100 bg-white p-1.5 text-[#0d1a14] shadow-2xl">
          <button type="button" role="menuitem" onClick={pick(onWorkspace)} className={item}>
            <LayoutGrid size={18} className="mt-0.5 shrink-0 text-[#b8862f]" aria-hidden />
            <span><span className="block text-sm font-bold">Internal workspace</span><span className="block text-xs text-gray-500">What members and leaders work in</span></span>
          </button>
          <button type="button" role="menuitem" onClick={pick(onDiscovery)} className={item}>
            <Sparkles size={18} className="mt-0.5 shrink-0 text-[#b8862f]" aria-hidden />
            <span><span className="block text-sm font-bold">Discovery page</span><span className="block text-xs text-gray-500">What people who haven’t joined see</span></span>
          </button>
          <button type="button" role="menuitem" onClick={pick(onPreview)} className={item}>
            <Eye size={18} className="mt-0.5 shrink-0 text-[#b8862f]" aria-hidden />
            <span><span className="block text-sm font-bold">View as a visitor</span><span className="block text-xs text-gray-500">See the published Discovery page</span></span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ tabs */

export type TabItem = { key: WorkspaceTabKey; label: string; icon: React.ReactNode };

/** The department's tabs in its own order and names; only tabs this viewer may open are passed in. */
export function orderTabs(config: WorkspaceConfig, available: Map<WorkspaceTabKey, React.ReactNode>, editing = false): TabItem[] {
  const out: TabItem[] = [];
  for (const t of config.tabs) {
    if (!available.has(t.key)) continue;
    if (t.hidden && !editing) continue;
    out.push({ key: t.key, label: t.label || TAB_DEFAULT_LABELS[t.key], icon: available.get(t.key) });
  }
  return out;
}

export function WorkspaceTabs({ tabs, active, onSelect, disabled }: { tabs: TabItem[]; active: string; onSelect: (k: WorkspaceTabKey) => void; disabled?: boolean }) {
  return (
    <div className="no-scrollbar overflow-x-auto rounded-2xl border border-[#ebe6d8] bg-white p-1.5 shadow-[0_1px_3px_rgba(13,26,20,0.05)]">
      <nav className="flex min-w-max gap-1" aria-label="Department sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(t.key)}
            aria-current={active === t.key ? 'page' : undefined}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${active === t.key ? 'bg-[#0f3d2c] text-white shadow-sm' : 'text-[#37443c] hover:bg-[#f5f1e6]'} disabled:cursor-default`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ------------------------------------------------------------------ grid */

export type EditChrome = {
  /** Wraps each card (toolbar, drag handle, selection). */
  card: (w: WorkspaceWidget, section: WorkspaceSection, index: number, children: React.ReactNode) => React.ReactNode;
  /** Shown at the end of each section (drop zone). */
  sectionEnd: (section: WorkspaceSection) => React.ReactNode;
  sectionHeader: (section: WorkspaceSection, index: number) => React.ReactNode;
};

export function WorkspaceGrid({ config, env, edit }: { config: WorkspaceConfig; env: WidgetEnv; edit?: EditChrome }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { theme } = config;
  const gap = GAP[theme.spacing];
  const sections = edit ? config.sections : config.sections.filter((s) => !s.hidden);
  return (
    <div ref={ref} className="min-w-0" style={{ display: 'grid', gap: gap + 8 }}>
      {sections.map((s, si) => {
        const cards = edit ? s.widgets : s.widgets.filter((w) => widgetHasContent(w, env));
        if (!edit && !cards.length) return null;
        const divided = theme.sectionStyle === 'divided' && si > 0;
        return (
          <section key={s.id} aria-label={s.title || undefined} className={`${divided ? 'border-t border-[#e6dfcc] pt-6' : ''} ${edit && s.hidden ? 'opacity-60' : ''}`}>
            {edit ? edit.sectionHeader(s, si) : s.title ? (
              theme.sectionStyle === 'titled' ? (
                <h2 className="mb-3 flex items-center gap-3 text-lg font-black text-[#0d1a14]"><span className="h-5 w-1 rounded-full bg-[#b8862f]" aria-hidden />{s.title}</h2>
              ) : (
                <h2 className="mb-3 text-[11px] font-black uppercase tracking-[0.16em] text-gray-500">{s.title}</h2>
              )
            ) : null}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap }}>
              {cards.map((w, i) => {
                const style = cardStyleOf(w, theme.cardStyle);
                const span = spanFor(w.size, width || 1200);
                const card = <WidgetCard w={w} accent={env.accent} style={style} dim={edit && (w.hidden || !widgetHasContent(w, env))}><WidgetBody w={w} env={env} style={style} /></WidgetCard>;
                return (
                  <div key={w.id} className="min-w-0" style={{ gridColumn: `span ${span} / span ${span}` }}>
                    {edit ? edit.card(w, s, i, card) : card}
                  </div>
                );
              })}
              {edit ? <div style={{ gridColumn: 'span 12 / span 12' }}>{edit.sectionEnd(s)}</div> : null}
            </div>
          </section>
        );
      })}
      {!edit && !sections.some((s) => s.widgets.some((w) => widgetHasContent(w, env))) ? (
        <p className="rounded-3xl border border-dashed border-gray-200 bg-white/60 p-8 text-center text-sm text-gray-500">This workspace is empty for now.</p>
      ) : null}
    </div>
  );
}
