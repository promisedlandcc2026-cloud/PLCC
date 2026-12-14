import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  MoreHorizontal,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  SignalHigh,
  Users,
  X,
} from 'lucide-react';
import { DEPT_ROLE_LABELS, departmentsApi, DepartmentsError, type ChurchAccess, type DepartmentSummary } from '../../lib/departments';
import { DeptIcon } from './DeptIcon';

/**
 * PLCC Core Departments directory (Nov 25 2026; redesigned Dec 12 2026): sunrise banner, actions,
 * search, Active/Archived filters, sorting, and a grid or list of every department. Everything
 * shown comes from the departments API.
 */

type Filter = 'all' | 'active' | 'archived';
type Sort = 'name' | 'name_desc' | 'people' | 'people_asc';
type View = 'grid' | 'list';

const SORTS: { key: Sort; label: string }[] = [
  { key: 'name', label: 'Name (A–Z)' },
  { key: 'name_desc', label: 'Name (Z–A)' },
  { key: 'people', label: 'Most people' },
  { key: 'people_asc', label: 'Fewest people' },
];

const VIEW_KEY = 'plcc.departments.view';
function savedView(): View {
  try { return window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
}

/** Lighter shade of a department colour, for the icon tile gradient. */
function lighten(hex: string, by = 0.28): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = hex.slice(1);
  return `#${[0, 2, 4].map((i) => {
    const v = parseInt(n.slice(i, i + 2), 16);
    return Math.round(v + (255 - v) * by).toString(16).padStart(2, '0');
  }).join('')}`;
}

export default function DepartmentsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<DepartmentSummary[]>([]);
  const [me, setMe] = useState<ChurchAccess | null>(null);
  const [pending, setPending] = useState(0);
  const [showApprovals, setShowApprovals] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; setup: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('name');
  const [view, setView] = useState<View>(savedView);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [mission, setMission] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await departmentsApi.list();
      setItems(data.departments);
      setMe(data.me);
      setPending(data.pendingApprovals || 0);
      setShowApprovals(Boolean(data.showApprovals));
      setError(null);
    } catch (e) {
      setError({ msg: (e as Error).message, setup: e instanceof DepartmentsError && e.setupNeeded });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const chooseView = (v: View) => {
    setView(v);
    try { window.localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ }
  };

  const counts = useMemo(() => ({
    all: items.length,
    active: items.filter((d) => d.isActive).length,
    archived: items.filter((d) => !d.isActive).length,
  }), [items]);
  const mine = items.filter((d) => d.myRole && d.isActive);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((d) => {
      if (filter === 'active' && !d.isActive) return false;
      if (filter === 'archived' && d.isActive) return false;
      if (!q) return true;
      return d.name.toLowerCase().includes(q) || d.mission.toLowerCase().includes(q) || (d.head?.name || '').toLowerCase().includes(q);
    });
    const byName = (a: DepartmentSummary, b: DepartmentSummary) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    return [...list].sort((a, b) => {
      if (sort === 'name_desc') return byName(b, a);
      if (sort === 'people') return b.memberCount - a.memberCount || byName(a, b);
      if (sort === 'people_asc') return a.memberCount - b.memberCount || byName(a, b);
      return byName(a, b);
    });
  }, [items, query, filter, sort]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      const { id } = await departmentsApi.post({ action: 'create', name, mission });
      setCreating(false);
      setName('');
      setMission('');
      if (id) navigate(`/departments/${id}`); else void load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toolBtn = 'inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-[#e6e0d0] bg-white px-4 text-[15px] font-bold text-[#1d2a22] shadow-[0_1px_2px_rgba(13,26,20,0.04)] hover:bg-[#fbf8f0]';

  return (
    <div className="mx-auto max-w-[1240px] px-3 pb-24 pt-4 sm:px-5 sm:pt-6">
      {/* Banner */}
      <header className="relative overflow-hidden rounded-[26px] bg-[#3a2a4a] text-white shadow-[0_18px_40px_-26px_rgba(40,20,50,0.8)]">
        <img src="/images/departments/banner-sunrise.webp" alt="" aria-hidden className="absolute inset-y-0 right-0 h-full w-full object-cover sm:w-[72%]" style={{ objectPosition: 'center 62%', WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, #000 32%)', maskImage: 'linear-gradient(90deg, transparent 0%, #000 32%)' }} />
        <div aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(48,30,64,0.96) 0%, rgba(62,36,72,0.82) 30%, rgba(80,40,60,0.28) 62%, rgba(0,0,0,0) 100%)' }} />
        <div className="relative flex gap-4 px-5 py-6 sm:gap-5 sm:px-9 sm:py-7">
          <span aria-hidden className="w-1.5 shrink-0 rounded-full bg-gradient-to-b from-[#f2c45a] to-[#d99a2b]" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#f2c45a] sm:text-sm">PLCC Canaan</p>
            <h1 className="mt-0.5 text-[34px] font-semibold leading-tight sm:text-[52px]" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>Departments</h1>
            <p className="mt-1 max-w-xl text-[15px] text-white/90 sm:text-lg">Every ministry, its leaders, its responsibilities and who it reports to.</p>
          </div>
        </div>
      </header>

      {/* Actions, search and view */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#ebe5d6] pb-5">
        <div className="flex flex-wrap gap-2.5">
          {me?.isStructureAdmin ? (
            <button type="button" onClick={() => setCreating(true)} className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-[#1f5a36] px-5 text-[15px] font-bold text-white shadow-sm hover:bg-[#184a2c]">
              <Plus size={18} aria-hidden /> New Department
            </button>
          ) : null}
          {me?.isOversight || me?.isStructureAdmin ? (
            <button type="button" onClick={() => navigate('/departments/performance')} className={toolBtn}><SignalHigh size={18} aria-hidden /> Performance</button>
          ) : null}
          {showApprovals ? (
            <button type="button" onClick={() => navigate('/departments/approvals')} className={toolBtn}>
              <Check size={18} aria-hidden /> Approval Mailbox
              {pending ? <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#d99a2b] px-1.5 text-xs font-black text-white" aria-label={`${pending} waiting`}>{pending}</span> : null}
            </button>
          ) : null}
          {me?.isStructureAdmin ? (
            <button type="button" onClick={() => navigate('/departments/permissions')} className={toolBtn}><Shield size={18} aria-hidden /> Permissions</button>
          ) : null}
        </div>
        <div className="flex w-full min-w-0 gap-2.5 sm:w-auto sm:flex-1 lg:max-w-[360px] xl:ml-auto">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search departments</span>
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" placeholder="Search departments…" className="min-h-[46px] w-full rounded-2xl border border-[#e6e0d0] bg-white pl-11 pr-10 text-base text-[#1d2a22] placeholder:text-gray-500 focus:border-[#1f5a36] focus:outline-none focus:ring-1 focus:ring-[#1f5a36] [&::-webkit-search-cancel-button]:hidden" />
            {query ? <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"><X size={16} aria-hidden /></button> : null}
          </label>
          <div className="flex shrink-0 rounded-2xl border border-[#e6e0d0] bg-white p-1" role="group" aria-label="Layout">
            {([['grid', LayoutGrid, 'Grid view'], ['list', List, 'List view']] as const).map(([k, I, label]) => (
              <button key={k} type="button" onClick={() => chooseView(k)} aria-pressed={view === k} aria-label={label} title={label} className={`flex h-[38px] w-11 items-center justify-center rounded-xl ${view === k ? 'bg-[#f2c45a] text-[#2a2010]' : 'text-[#1d2a22] hover:bg-gray-50'}`}><I size={19} aria-hidden /></button>
            ))}
          </div>
        </div>
      </div>

      {me?.isOversight ? (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#1f5a36]/[0.07] px-3 py-1.5 text-xs font-bold text-[#1f5a36]">
          <ShieldCheck size={14} aria-hidden /> You have oversight of every department
        </p>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-20 text-gray-400"><Loader2 className="animate-spin" aria-label="Loading" /></div>
      ) : error ? (
        <div className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-6">
          <p className="font-bold text-amber-900">{error.setup ? 'Departments need a one-time setup' : 'Could not load departments'}</p>
          <p className="mt-1 text-sm text-amber-800">{error.msg}</p>
        </div>
      ) : (
        <>
          {/* Filters and sort */}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-wrap gap-2" role="radiogroup" aria-label="Show">
              {([['all', 'All Departments', null], ['active', 'Active', '#2f8a3e'], ['archived', 'Archived', '#7b7f86']] as const).map(([k, label, dot]) => (
                <button key={k} type="button" role="radio" aria-checked={filter === k} onClick={() => setFilter(k)} className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-sm sm:px-5 sm:text-[15px] ${filter === k ? 'border-[#e2b54d] bg-[#fdf3d9] font-black text-[#2a2010]' : 'border-[#e6e0d0] bg-white font-semibold text-[#1d2a22] hover:bg-[#fbf8f0]'}`}>
                  {dot ? <span className="h-2.5 w-2.5 rounded-full" style={{ background: dot }} aria-hidden /> : null}
                  {label} ({counts[k]})
                </button>
              ))}
            </div>
            <SortMenu value={sort} onChange={setSort} />
          </div>

          {/* Quick way into my own teams' rotas */}
          {mine.length && filter !== 'archived' && !query ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-black uppercase tracking-[0.14em] text-gray-500">My teams</span>
              {mine.map((d) => (
                <button key={d.id} type="button" onClick={() => navigate(`/departments/${d.id}?tab=schedule`)} className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#e6e0d0] bg-white pl-1.5 pr-3 text-sm font-bold text-[#1d2a22] hover:bg-[#fbf8f0]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: d.color }}><DeptIcon name={d.icon} size={14} /></span>
                  {d.name}
                  <span className="text-xs font-semibold text-gray-500">· {d.myRole ? DEPT_ROLE_LABELS[d.myRole] : ''}</span>
                </button>
              ))}
            </div>
          ) : null}

          {shown.length ? (
            view === 'grid' ? (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((d) => <DeptCard key={d.id} d={d} onOpen={(path) => navigate(path)} />)}
              </div>
            ) : (
              <ul className="mt-5 overflow-hidden rounded-[22px] border border-[#ece6d6] bg-white shadow-[0_1px_3px_rgba(13,26,20,0.05)]">
                {shown.map((d) => <DeptRow key={d.id} d={d} onOpen={(path) => navigate(path)} />)}
              </ul>
            )
          ) : (
            <p className="mt-10 text-center text-sm text-gray-500">
              {query ? `No departments match “${query}”.` : filter === 'archived' ? 'No archived departments.' : 'No departments yet.'}
            </p>
          )}
        </>
      )}

      {creating ? (
        <div className="fixed inset-0 z-[160] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6" onClick={() => !busy && setCreating(false)}>
          <form onSubmit={create} onClick={(e) => e.stopPropagation()} className="w-full rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black text-[#0d1a14]">New department</h2>
              <button type="button" onClick={() => setCreating(false)} className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100" aria-label="Close"><X size={18} /></button>
            </div>
            <label className="mt-4 block text-sm font-bold text-gray-700">Name
              <input autoFocus required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Hospitality" className="mt-1 min-h-[48px] w-full rounded-xl border border-gray-200 px-3 text-base font-normal" />
            </label>
            <label className="mt-3 block text-sm font-bold text-gray-700">Mission <span className="font-normal text-gray-400">(optional)</span>
              <textarea maxLength={600} rows={3} value={mission} onChange={(e) => setMission(e.target.value)} placeholder="What this department exists to do" className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-base font-normal" />
            </label>
            {formError ? <p className="mt-2 text-sm text-red-600">{formError}</p> : null}
            <p className="mt-3 text-xs text-gray-400">You can add values, responsibilities, leaders and members next. A workspace is set up for it automatically.</p>
            <button type="submit" disabled={busy} className="mt-4 min-h-[48px] w-full rounded-xl bg-[#1f5a36] font-bold text-white disabled:opacity-50">{busy ? 'Creating…' : 'Create department'}</button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ bits */

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent | TouchEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);
  return ref;
}

function SortMenu({ value, onChange }: { value: Sort; onChange: (s: Sort) => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(open, close);
  const current = SORTS.find((s) => s.key === value)!;
  return (
    <div ref={ref} className="relative sm:ml-auto">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} className="inline-flex min-h-[44px] w-full items-center justify-between gap-6 rounded-full border border-[#e6e0d0] bg-white px-5 text-[15px] text-[#1d2a22] hover:bg-[#fbf8f0] sm:w-auto">
        <span>Sort by: {current.label}</span> <ChevronDown size={17} aria-hidden />
      </button>
      {open ? (
        <ul role="listbox" aria-label="Sort by" className="absolute right-0 z-30 mt-2 w-56 rounded-2xl border border-gray-100 bg-white p-1.5 shadow-xl">
          {SORTS.map((s) => (
            <li key={s.key}>
              <button type="button" role="option" aria-selected={s.key === value} onClick={() => { onChange(s.key); setOpen(false); }} className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-left text-sm ${s.key === value ? 'bg-[#fdf3d9] font-bold text-[#2a2010]' : 'text-[#1d2a22] hover:bg-gray-50'}`}>
                {s.label} {s.key === value ? <Check size={15} aria-hidden /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function IconTile({ d, size = 'lg' }: { d: DepartmentSummary; size?: 'lg' | 'sm' }) {
  const box = size === 'lg' ? 'h-[60px] w-[60px] rounded-[18px]' : 'h-11 w-11 rounded-[14px]';
  return (
    <span className={`flex shrink-0 items-center justify-center text-white shadow-[0_6px_14px_-8px_rgba(0,0,0,0.5)] ${box}`} style={{ background: `linear-gradient(150deg, ${lighten(d.color)} 0%, ${d.color} 70%)` }}>
      <DeptIcon name={d.icon} size={size === 'lg' ? 30 : 22} strokeWidth={2.1} />
    </span>
  );
}

/** "…" menu on each department: only things this person can actually do. */
function CardMenu({ d, onOpen }: { d: DepartmentSummary; onOpen: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(open, close);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/#/departments/${d.id}`);
      setCopied(true);
      window.setTimeout(() => { setCopied(false); setOpen(false); }, 1100);
    } catch { setOpen(false); }
  };
  const item = 'flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm text-[#1d2a22] hover:bg-gray-50';
  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={`More for ${d.name}`} aria-haspopup="menu" aria-expanded={open} className="flex h-9 w-9 items-center justify-center rounded-full text-[#1d2a22] hover:bg-black/5">
        <MoreHorizontal size={20} aria-hidden />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-52 rounded-2xl border border-gray-100 bg-white p-1.5 shadow-xl">
          <button type="button" role="menuitem" className={item} onClick={() => onOpen(`/departments/${d.id}`)}><ExternalLink size={15} aria-hidden /> Open workspace</button>
          {d.myRole && d.isActive ? <button type="button" role="menuitem" className={item} onClick={() => onOpen(`/departments/${d.id}?tab=schedule`)}><CalendarDays size={15} aria-hidden /> Team schedule</button> : null}
          <button type="button" role="menuitem" className={item} onClick={() => void copy()}>{copied ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />} {copied ? 'Link copied' : 'Copy link'}</button>
        </div>
      ) : null}
    </div>
  );
}

function HeadLine({ d }: { d: DepartmentSummary }) {
  return d.head
    ? <span className="min-w-0 truncate text-[15px] text-[#3a463f]">Head: <b className="font-bold text-[#141c17]">{d.head.name}</b></span>
    : <span className="text-[15px] font-bold text-amber-700">No head yet</span>;
}

function DeptCard({ d, onOpen }: { d: DepartmentSummary; onOpen: (path: string) => void }) {
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={() => onOpen(`/departments/${d.id}`)}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(`/departments/${d.id}`); }}
      aria-label={`${d.name}${d.isActive ? '' : ' (archived)'}`}
      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-[22px] border border-[#efe9da] bg-white shadow-[0_2px_10px_-4px_rgba(60,45,20,0.14)] transition-shadow hover:shadow-[0_14px_30px_-16px_rgba(60,45,20,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1f5a36] ${d.isActive ? '' : 'opacity-70'}`}
    >
      {/* soft warm sweep in the bottom corner */}
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 100% 100%, rgba(248,226,178,0.55) 0%, rgba(252,243,224,0.35) 32%, rgba(255,255,255,0) 58%)' }} />
      <div className="relative flex flex-1 items-start gap-4 p-5 pb-4">
        <IconTile d={d} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <h2 className="min-w-0 flex-1 text-[21px] font-black leading-tight text-[#141c17]">
              {d.name}
              {!d.isActive ? <span className="ml-2 inline-block rounded-full bg-gray-100 px-2 py-0.5 align-middle text-[11px] font-bold text-gray-600">Archived</span> : null}
            </h2>
            <CardMenu d={d} onOpen={onOpen} />
          </div>
          <p className="mt-1.5 line-clamp-3 text-[15px] leading-snug text-[#3a463f]">{d.mission || 'No mission written yet.'}</p>
        </div>
      </div>
      <div className="relative mx-5 flex items-center justify-between gap-3 border-t border-[#f0eadc] py-3.5">
        <HeadLine d={d} />
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[15px] text-[#3a463f]" aria-label={`${d.memberCount} people`}>
          <Users size={17} aria-hidden /> {d.memberCount}
        </span>
      </div>
    </div>
  );
}

function DeptRow({ d, onOpen }: { d: DepartmentSummary; onOpen: (path: string) => void }) {
  return (
    <li className="border-b border-[#f0eadc] last:border-b-0">
      <div
        role="link"
        tabIndex={0}
        onClick={() => onOpen(`/departments/${d.id}`)}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen(`/departments/${d.id}`); }}
        className={`flex cursor-pointer items-center gap-3.5 px-4 py-3.5 hover:bg-[#fcf9f1] sm:px-5 ${d.isActive ? '' : 'opacity-70'}`}
      >
        <IconTile d={d} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-black text-[#141c17]">
            {d.name}
            {!d.isActive ? <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-600">Archived</span> : null}
          </p>
          <p className="truncate text-sm text-[#5a655e]">{d.mission || 'No mission written yet.'}</p>
        </div>
        <div className="hidden w-56 shrink-0 md:block"><HeadLine d={d} /></div>
        <span className="hidden w-14 shrink-0 items-center justify-end gap-1.5 text-sm text-[#3a463f] sm:inline-flex"><Users size={16} aria-hidden /> {d.memberCount}</span>
        <CardMenu d={d} onOpen={onOpen} />
        <ChevronRight size={18} className="hidden shrink-0 text-gray-400 sm:block" aria-hidden />
      </div>
    </li>
  );
}
