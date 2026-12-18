import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Baby,
  BookOpen,
  CalendarCheck,
  Award,
  Check,
  Flame,
  Home,
  Link2,
  Loader2,
  Play,
  Sprout,
  Video,
  MoreHorizontal,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { FamilyVoiceHuddle } from '../../components/family/FamilyVoiceHuddle';
import {
  createFamilyHuddleInvite,
  familyInviteAbsoluteUrl,
  fetchFamilyHuddleStatus,
  addFamilyMember,
  fetchFamilyHuddleSummary,
  inviteExpiryLabel,
  removeFamilyMember,
  whatsappInviteHref,
} from '../../lib/familyHuddleClient';
import { FamilyHuddleError, type FamilyHuddleSummary, type FamilySummaryPerson } from '../../lib/familyHuddleTypes';
import {
  createParentDependent,
  fetchKidsView,
  KIDS_THEME_OPTIONS,
  listParentDependents,
  ParentDependentError,
  updateParentDependent,
  type KidsTheme,
  type KidsViewData,
  type ParentDependent,
} from '../../lib/parentDependentsClient';
import { REVEAL_REWARD } from '../../lib/revealTheWord';
import AskAdminTitleLink from '../../components/common/AskAdminTitleLink';

type HuddleMode = 'start' | 'join' | null;
type AddMode = 'child' | 'adult';

/* Canaan's reading-first language: serif for names and headings, 16px body,
   44px+ tap targets. The kids' own artwork brings the colour. */
const SERIF: React.CSSProperties = { fontFamily: "'Fraunces', Georgia, serif" };

const INPUT =
  'h-12 px-4 bg-white rounded-xl border border-gray-200 text-base text-[#16251f] placeholder:text-gray-400 outline-none focus:border-burgundy/50 focus-visible:ring-2 focus-visible:ring-burgundy/20';
const PRIMARY_BTN =
  'h-12 px-5 rounded-xl bg-burgundy text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-burgundy';
const GHOST_BTN =
  'h-12 px-5 rounded-xl border border-gray-200 bg-white text-[#16251f] font-semibold text-[15px] inline-flex items-center justify-center gap-2 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/30';

/* My Family palette (PLCC Canaan, Dec 2026 mockup): warm cream cards, deep green, gold. */
const FAM = {
  page: '#FBF5EA',
  card: '#FFFBF3',
  line: '#F0E4CC',
  ink: '#12301E',
  muted: '#5F6B62',
  green: 'linear-gradient(180deg,#2E7D3C 0%,#1C5E2B 100%)',
  greenSolid: '#1F6230',
  gold: '#E8B53A',
  shadow: '0 10px 24px rgba(92,70,30,.08), 0 1px 2px rgba(92,70,30,.06)',
};
const CARD_CLS = 'rounded-[24px] border';
const cardStyle: React.CSSProperties = { background: FAM.card, borderColor: FAM.line, boxShadow: FAM.shadow };

const THEME_ART: Record<KidsTheme, { hero: string; avatar: string; focus: string; ring: string }> = {
  soft_garden: { hero: '/kids-view/g-scenery.webp', avatar: '/kids-view/g-avatar.webp', focus: '60% 50%', ring: '#F3E4F7' },
  adventure: { hero: '/kids-view/b-scenery.webp', avatar: '/kids-view/b-avatar.webp', focus: '50% 40%', ring: '#F2C24B' },
};

const cleanName = (s: string) => s.replace(/\([^)]*\)?|\)/g, ' ').replace(/\s+/g, ' ').trim();

function initials(name: string): string {
  const parts = cleanName(name).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function Avatar({ name, tone, size = 44 }: { name: string; tone: 'adult' | 'self'; size?: number }) {
  return (
    <span
      aria-hidden
      className={`rounded-full shrink-0 inline-flex items-center justify-center text-[15px] font-semibold ${
        tone === 'self' ? 'bg-burgundy text-[#f3dc95]' : 'bg-[#efe6d2] text-burgundy'
      }`}
      style={{ width: size, height: size }}
    >
      {initials(name)}
    </span>
  );
}

function Notice({ tone, children }: { tone: 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`text-[15px] rounded-xl px-4 py-3 ${tone === 'error' ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'}`}
    >
      {children}
    </p>
  );
}

function nameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function relationshipLabel(rel: string | null): string {
  if (!rel) return '';
  const s = rel.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* --------------------------- Small ⋯ menu --------------------------- */

function RowMenu({ label, items }: { label: string; items: Array<{ label: string; icon: React.ReactNode; danger?: boolean; onSelect: () => void }> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-11 h-11 rounded-full inline-flex items-center justify-center text-gray-500 hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/30"
      >
        <MoreHorizontal size={20} aria-hidden />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-12 z-30 min-w-[190px] rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-black/5">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
              className={`w-full h-11 px-3 rounded-xl flex items-center gap-2.5 text-[15px] font-medium text-left ${
                it.danger ? 'text-rose-700 hover:bg-rose-50' : 'text-[#16251f] hover:bg-gray-50'
              }`}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------ Dialog ------------------------------ */

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  // Keep the latest onClose without re-running the open/close effect. The parent passes
  // a new function on every render (every keystroke), and re-running the effect used to
  // pull focus out of the text box after each letter.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const box = panel.current;
    (box?.querySelector<HTMLElement>('input, select, textarea') || box?.querySelector<HTMLElement>('button'))?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#fcfaf7] p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[1.6rem] leading-tight font-semibold text-[#0d1a14]" style={SERIF}>
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -mr-2 -mt-1 rounded-full inline-flex items-center justify-center text-gray-500 hover:bg-black/5">
            <X size={20} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ThemePicker({ value, onChange, name, disabled }: { value: KidsTheme; onChange: (t: KidsTheme) => void; name: string; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={name} className="grid grid-cols-2 gap-2.5">
      {KIDS_THEME_OPTIONS.map((opt) => {
        const on = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className="relative min-h-[54px] px-2 py-2 rounded-2xl border-2 inline-flex items-center gap-2 text-[14px] sm:text-[15px] font-semibold whitespace-nowrap transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            style={on ? { borderColor: '#C9A35A', background: '#FFFFFF', color: FAM.ink } : { borderColor: 'transparent', background: '#F2EEE6', color: '#3D4A41' }}
          >
            <img src={THEME_ART[opt.value].avatar} alt="" className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shrink-0" />
            {opt.label}
            {on ? (
              <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center ring-2 ring-white" aria-hidden>
                <Check size={14} strokeWidth={3.5} />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ----------------------------- Kid card ----------------------------- */

function KidCard({
  dep,
  kid,
  stats,
  busy,
  themeSaving,
  onTheme,
  onEdit,
  onRemove,
}: {
  dep: FamilySummaryPerson;
  kid?: ParentDependent;
  stats?: KidsViewData | null;
  busy: boolean;
  themeSaving: boolean;
  onTheme: (t: KidsTheme) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const theme: KidsTheme = kid?.kidsTheme || 'soft_garden';
  const art = THEME_ART[theme];
  const name = cleanName(dep.displayName) || 'Child';
  const first = name.split(' ')[0];
  const office = Boolean(kid?.guardianOnly);
  const sub = [kid?.age ? `Age ${kid.age}` : relationshipLabel(dep.relationship) || 'Child', stats ? `${stats.level.title} (Level ${stats.level.level})` : null]
    .filter(Boolean)
    .join(' • ');
  const tiles = [
    { label: 'Streak', value: stats ? stats.stats.weekStreak : '–', icon: <Flame size={18} className="text-orange-500" aria-hidden /> },
    { label: 'Points', value: stats ? stats.stats.lifetimePoints : '–', icon: <Star size={18} className="text-amber-500" aria-hidden /> },
    {
      label: 'Bucks',
      value: stats?.bucks ? stats.bucks.balance : typeof kid?.bucksBalance === 'number' ? kid.bucksBalance : '–',
      icon: <img src="/images/awc-bucks/coin-64.png" width={18} height={18} alt="" />,
    },
    {
      label: 'Bible',
      hint: 'Bible stars from stories, quizzes, verses and the map in My Bible',
      value: stats ? (stats.bibleStars ?? 0) : '–',
      icon: <BookOpen size={18} className="text-violet-500" aria-hidden />,
    },
  ];

  return (
    <li className="rounded-[20px] overflow-hidden bg-white border" style={{ borderColor: FAM.line }}>
      <div className="relative h-28 sm:h-32">
        <img src={art.hero} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: art.focus }} />
        {!office ? (
          <div className="absolute top-2 right-2 rounded-full bg-white/95 shadow-sm">
            <RowMenu
              label={`Options for ${name}`}
              items={[
                { label: 'Edit details', icon: <Pencil size={17} aria-hidden />, onSelect: onEdit },
                { label: 'Remove from family', icon: <Trash2 size={17} aria-hidden />, danger: true, onSelect: onRemove },
              ]}
            />
          </div>
        ) : null}
      </div>
      <div className="px-4 sm:px-5 pb-5">
        <div className="flex items-start gap-3 sm:gap-4">
          <img
            src={art.avatar}
            alt=""
            className="w-24 h-24 sm:w-28 sm:h-28 -mt-12 sm:-mt-14 rounded-full object-cover shrink-0 relative"
            style={{ border: `5px solid ${theme === 'adventure' ? art.ring : '#FCE7C8'}`, boxShadow: '0 8px 18px rgba(0,0,0,.16)' }}
          />
          <div className="min-w-0 pt-2">
            <h3 className="text-[1.45rem] leading-tight font-semibold break-words" style={{ ...SERIF, color: FAM.ink }}>
              {name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-[15px]" style={{ color: FAM.muted }}>
              <Sprout size={17} className="text-emerald-600 shrink-0" aria-hidden />
              {sub}
              {busy ? <Loader2 size={14} className="animate-spin" aria-label="Working" /> : null}
            </p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-4 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-2xl px-1.5 py-2.5 text-center" style={{ background: FAM.page }} title={'hint' in t ? t.hint : undefined}>
              <dt className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-[12px] sm:text-[13px] font-medium" style={{ color: FAM.ink }}>
                {t.icon}
                <span>{t.label}</span>
                {'hint' in t ? <span className="sr-only"> stars</span> : null}
              </dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums" style={{ color: FAM.ink }}>
                {t.value}
              </dd>
            </div>
          ))}
        </dl>

        {kid ? (
          <>
            <Link
              to={`/family/kids/${kid.id}`}
              className="mt-4 h-12 rounded-full text-white inline-flex w-full items-center justify-center gap-2 text-[16px] font-semibold transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-700"
              style={{ background: FAM.green, boxShadow: '0 6px 14px rgba(31,98,48,.28)' }}
            >
              <Play size={18} fill="#F4C84A" stroke="#F4C84A" aria-hidden />
              Open {first}'s Kids View
            </Link>
            <div className="mt-4 pt-3 border-t" style={{ borderColor: FAM.line }}>
              <p className="text-[14px] font-medium mb-2" style={{ color: FAM.ink }}>
                Kids View Look
              </p>
              <ThemePicker value={theme} onChange={onTheme} name={`Kids View look for ${name}`} disabled={themeSaving} />
            </div>
            {office ? <p className="mt-3 text-[13px] text-gray-500">Linked by the church office. Ask the office to change or remove.</p> : null}
          </>
        ) : (
          <p className="mt-4 text-[14px] text-gray-500">Kids View will appear here once this child's record is set up.</p>
        )}
      </div>
    </li>
  );
}

function AddChildCard({ onAdd }: { onAdd: () => void }) {
  const steps = [
    { icon: <CalendarCheck size={22} className="text-emerald-700" aria-hidden />, title: 'Check in on Sunday', text: 'Their QR at the Kids Desk earns points.' },
    { icon: <BookOpen size={22} className="text-violet-600" aria-hidden />, title: 'Reveal the Word', text: `The daily Bible challenge earns ${REVEAL_REWARD} Bucks.` },
    { icon: <Award size={22} className="text-orange-500" aria-hidden />, title: 'Badges and Levels', text: '13 badges to unlock, from Seedling to Legend.' },
  ];
  return (
    <section
      aria-labelledby="add-child-heading"
      className="rounded-[24px] border-2 border-dashed p-3 sm:p-4 flex flex-col"
      style={{ background: FAM.card, borderColor: '#E9CF95' }}
    >
      <button
        type="button"
        onClick={onAdd}
        aria-label="Add another child"
        className="group relative h-36 sm:h-40 w-full overflow-hidden rounded-[18px] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
      >
        <img src={THEME_ART.adventure.hero} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" style={{ objectPosition: '55% 45%' }} />
        <span className="absolute left-1/2 -translate-x-1/2 bottom-[-6px] sm:bottom-[-4px] w-[72px] h-[72px] rounded-full bg-white/95 inline-flex items-center justify-center shadow-lg" style={{ color: '#5E8F2E' }}>
          <Plus size={34} strokeWidth={2.5} aria-hidden />
        </span>
      </button>
      <div className="px-2 pt-5 flex-1 flex flex-col">
        <h2 id="add-child-heading" className="text-[1.6rem] leading-tight font-semibold" style={{ ...SERIF, color: FAM.ink }}>
          Add Another Child
        </h2>
        <p className="mt-1 text-[16px]" style={{ color: FAM.muted }}>
          Set up a Kids View for another child in your family.
        </p>
        <ul className="mt-5 space-y-4">
          {steps.map((st) => (
            <li key={st.title} className="flex gap-3">
              <span className="mt-0.5 shrink-0">{st.icon}</span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold" style={{ color: FAM.ink }}>
                  {st.title}
                </span>
                <span className="block text-[14px] leading-snug" style={{ color: FAM.muted }}>
                  {st.text}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-6">
          <button
            type="button"
            onClick={onAdd}
            className="h-12 w-full rounded-2xl bg-white border text-[16px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#FFF8EA] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            style={{ borderColor: FAM.line, color: FAM.ink, boxShadow: FAM.shadow }}
          >
            <UserPlus size={20} aria-hidden />
            Add a Child
          </button>
        </div>
      </div>
    </section>
  );
}

function StatTile({ icon, label, value }: { icon: string; label: string; value: React.ReactNode }) {
  return (
    <div className={`${CARD_CLS} flex items-center gap-2.5 px-3 py-3`} style={cardStyle}>
      <img src={icon} alt="" className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />
      <div className="min-w-0">
        <p className="text-[14px] font-medium leading-tight whitespace-nowrap" style={{ color: FAM.ink }}>
          {label}
        </p>
        <p className="text-[1.35rem] sm:text-[1.5rem] leading-tight font-semibold tabular-nums whitespace-nowrap" style={{ color: FAM.ink }}>
          {value}
        </p>
      </div>
    </div>
  );
}

function RosterSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-hidden>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
        {[0, 1, 2, 3, 4].map((n) => (
          <div key={n} className="rounded-[24px] bg-white/80 h-20" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {[0, 1, 2].map((n) => (
          <div key={n} className="rounded-[24px] bg-white/80 h-96" />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------- Page ------------------------------- */

export default function MyFamilyPage() {
  const [summary, setSummary] = useState<FamilyHuddleSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [huddleLive, setHuddleLive] = useState(false);
  const [huddleCount, setHuddleCount] = useState(0);
  const [huddleConfigured, setHuddleConfigured] = useState(true);
  const [huddleMode, setHuddleMode] = useState<HuddleMode>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [kids, setKids] = useState<ParentDependent[]>([]);
  const [kidStats, setKidStats] = useState<Record<string, KidsViewData | null>>({});
  const [themeSavingId, setThemeSavingId] = useState<string | null>(null);
  const [pageOk, setPageOk] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Add dialog
  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>('child');
  const [childFirst, setChildFirst] = useState('');
  const [childLast, setChildLast] = useState('');
  const [childAge, setChildAge] = useState('');
  const [childTheme, setChildTheme] = useState<KidsTheme>('soft_garden');
  const [adultName, setAdultName] = useState('');
  const [adultRelationship, setAdultRelationship] = useState<'spouse' | 'other'>('spouse');
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit dialog
  const [editKid, setEditKid] = useState<ParentDependent | null>(null);
  const [editFirst, setEditFirst] = useState('');
  const [editLast, setEditLast] = useState('');
  const [editAge, setEditAge] = useState('');

  const eligible = !error && Boolean(summary);

  const loadKids = useCallback(async () => {
    try {
      const listed = await listParentDependents();
      setKids(listed.structured);
      const entries = await Promise.all(
        listed.structured.map(async (k) => {
          try {
            return [k.id, await fetchKidsView(k.id)] as const;
          } catch {
            return [k.id, null] as const;
          }
        })
      );
      setKidStats(Object.fromEntries(entries));
    } catch {
      setKids([]);
    }
  }, []);

  const kidByName = new Map<string, ParentDependent>();
  for (const k of kids) {
    kidByName.set(nameKey(k.name), k);
    if (k.displayName) kidByName.set(nameKey(k.displayName), k);
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const data = await fetchFamilyHuddleSummary();
      setSummary(data);
      void loadKids();
    } catch (err) {
      setSummary(null);
      if (err instanceof FamilyHuddleError) {
        setError(err.message);
        setErrorCode(err.code);
      } else {
        setError('Could not load your family.');
      }
    } finally {
      setLoading(false);
    }
  }, [loadKids]);

  const refreshHuddleStatus = useCallback(async () => {
    if (!eligible) {
      setHuddleLive(false);
      setHuddleCount(0);
      return;
    }
    try {
      const status = await fetchFamilyHuddleStatus();
      setHuddleConfigured(status.configured);
      setHuddleLive(status.live);
      setHuddleCount(status.participantCount);
      if (status.householdName) {
        setSummary((prev) => (prev && prev.householdName !== status.householdName ? { ...prev, householdName: status.householdName } : prev));
      }
    } catch {
      /* keep last known status */
    }
  }, [eligible]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!eligible) return;
    void refreshHuddleStatus();
    const t = window.setInterval(() => void refreshHuddleStatus(), 10_000);
    return () => window.clearInterval(t);
  }, [eligible, refreshHuddleStatus]);

  const familyLast = (() => {
    const fromHousehold = (summary?.householdName || '').replace(/\s+household$/i, '').trim();
    if (fromHousehold && !/\s/.test(fromHousehold)) return fromHousehold;
    const parts = cleanName(summary?.self.displayName || '').split(' ');
    return parts.length > 1 ? parts[parts.length - 1] : '';
  })();
  const titleCase = (s: string) => s.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());

  const openAdd = (mode: AddMode) => {
    setAddMode(mode);
    setFormError(null);
    setChildLast((v) => v || titleCase(familyLast));
    setAddOpen(true);
  };

  const changeKidTheme = async (kid: ParentDependent, theme: KidsTheme) => {
    if (themeSavingId || (kid.kidsTheme || 'soft_garden') === theme) return;
    setThemeSavingId(kid.id);
    setPageError(null);
    setKids((prev) => prev.map((k) => (k.id === kid.id ? { ...k, kidsTheme: theme } : k)));
    try {
      await updateParentDependent({ childId: kid.id, kidsTheme: theme });
    } catch (err) {
      setKids((prev) => prev.map((k) => (k.id === kid.id ? { ...k, kidsTheme: kid.kidsTheme } : k)));
      setPageError(err instanceof ParentDependentError ? err.message : 'Could not change the theme.');
    } finally {
      setThemeSavingId(null);
    }
  };

  const addChild = async () => {
    const firstName = cleanName(childFirst);
    const lastName = cleanName(childLast);
    if (!firstName || formBusy) return;
    setFormBusy(true);
    setFormError(null);
    const typedAge = Number(childAge.trim());
    const adultByAge = childAge.trim() !== '' && Number.isFinite(typedAge) && typedAge >= 18;
    const full = `${firstName} ${lastName}`.trim();
    try {
      if (adultByAge) {
        const next = await addFamilyMember({ fullName: full, relationship: 'other' });
        setSummary(next);
        setPageOk(`${full} was added as an adult on the household.`);
      } else {
        const result = await createParentDependent({ firstName, lastName: lastName || undefined, age: childAge.trim() || undefined });
        if (childTheme !== 'soft_garden' && result.child?.id) {
          try {
            await updateParentDependent({ childId: result.child.id, kidsTheme: childTheme });
          } catch {
            /* theme is optional; child was still added */
          }
        }
        setPageOk(`${result.child.name} was added. No login needed for them.`);
        if (result.summary?.self?.displayName) {
          setSummary(result.summary);
          setError(null);
          setErrorCode(null);
          void loadKids();
        } else {
          await load();
        }
      }
      setChildFirst('');
      setChildAge('');
      setChildTheme('soft_garden');
      setAddOpen(false);
    } catch (err) {
      setFormError(
        err instanceof ParentDependentError || err instanceof FamilyHuddleError ? err.message : 'Could not add child. Try again or use Settings → Profile.'
      );
    } finally {
      setFormBusy(false);
    }
  };

  const addAdult = async () => {
    const name = cleanName(adultName);
    if (!name || formBusy) return;
    setFormBusy(true);
    setFormError(null);
    try {
      const next = await addFamilyMember({ fullName: name, relationship: adultRelationship });
      setSummary(next);
      setError(null);
      setErrorCode(null);
      setAdultName('');
      setPageOk(`${name} was added to your household.`);
      setAddOpen(false);
    } catch (err) {
      setFormError(err instanceof FamilyHuddleError ? err.message : 'Could not add that family member.');
    } finally {
      setFormBusy(false);
    }
  };

  const startEdit = (kid: ParentDependent) => {
    const parts = cleanName(kid.name).split(' ');
    setEditFirst(cleanName(kid.firstName || '') || parts[0] || '');
    setEditLast(cleanName(kid.lastName || '') || parts.slice(1).join(' '));
    setEditAge(kid.age || '');
    setFormError(null);
    setEditKid(kid);
  };

  const saveEdit = async () => {
    if (!editKid || formBusy) return;
    const firstName = cleanName(editFirst);
    if (!firstName) {
      setFormError('First name is required.');
      return;
    }
    setFormBusy(true);
    setFormError(null);
    try {
      await updateParentDependent({ childId: editKid.id, firstName, lastName: cleanName(editLast), age: editAge.trim() });
      setPageOk(`${firstName}'s details were saved.`);
      setEditKid(null);
      await load();
    } catch (err) {
      setFormError(err instanceof ParentDependentError ? err.message : 'Could not save those details.');
    } finally {
      setFormBusy(false);
    }
  };

  const removePerson = async (membershipId: string, displayName: string) => {
    if (!membershipId || removingId) return;
    if (!window.confirm(`Remove ${cleanName(displayName)} from your household?`)) return;
    setRemovingId(membershipId);
    setPageError(null);
    try {
      setSummary(await removeFamilyMember(membershipId));
      setPageOk(`${cleanName(displayName)} was removed from your household.`);
    } catch (err) {
      setPageError(err instanceof FamilyHuddleError ? err.message : 'Could not remove that family member.');
    } finally {
      setRemovingId(null);
    }
  };

  const shareInvite = async () => {
    setShareBusy(true);
    setShareMsg(null);
    setShareError(null);
    try {
      const invite = await createFamilyHuddleInvite();
      const url = familyInviteAbsoluteUrl(invite.path);
      const text = `Join our Family Ka Link on PLCC Canaan (${inviteExpiryLabel(invite.expiresAt)})`;
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Family Ka Link', text, url });
          setShareMsg('Invite shared.');
          return;
        }
      } catch {
        /* fall through */
      }
      try {
        await navigator.clipboard.writeText(url);
        setShareMsg('Invite link copied.');
      } catch {
        window.open(whatsappInviteHref(url, invite.expiresAt), '_blank', 'noopener,noreferrer');
        setShareMsg('Opened WhatsApp to share the invite.');
      }
    } catch (err) {
      setShareError(err instanceof FamilyHuddleError ? err.message : 'Could not create an invite link.');
    } finally {
      setShareBusy(false);
    }
  };

  const householdTitle = summary?.householdName || 'Your household';
  const memberCount = summary ? 1 + summary.adults.length + summary.dependents.length : 0;

  const kidList = kids.filter((k) => summary?.dependents.some((d) => kidByName.get(nameKey(d.displayName))?.id === k.id));
  const statsList = kidList.map((k) => kidStats[k.id]).filter((v): v is KidsViewData => Boolean(v));
  const totalPoints = statsList.reduce((a, v) => a + (v.stats.lifetimePoints || 0), 0);
  const totalBucks = kidList.reduce((a, k) => a + (kidStats[k.id]?.bucks?.balance ?? (typeof k.bucksBalance === 'number' ? k.bucksBalance : 0)), 0);
  const badgesEarned = statsList.reduce((a, v) => a + (v.badges?.filter((b) => b.earned).length ?? 0), 0);
  const badgesTotal = statsList.reduce((a, v) => a + (v.badges?.length ?? 0), 0) || 13 * Math.max(1, kidList.length);
  const childCount = summary?.dependents.length ?? 0;

  return (
    <div className="px-3 sm:px-5 pt-4 sm:pt-5 pb-24 max-w-[1320px] mx-auto space-y-5" style={{ background: FAM.page }}>
      {/* ------------------------------- Hero ------------------------------- */}
      <header className="relative overflow-hidden rounded-[28px] sm:min-h-[230px] lg:min-h-0 lg:aspect-[5.2/1]" style={{ boxShadow: FAM.shadow, background: '#FFF6E2' }}>
        <div className="relative h-[170px] sm:absolute sm:inset-0 sm:h-auto">
          <img
            src="/family/hero.webp"
            srcSet="/family/hero-1200.webp 1200w, /family/hero.webp 2120w"
            sizes="(min-width: 1024px) 1100px, 100vw"
            alt="A family reading the Bible together at sunrise"
            className="absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: '74% 22%' }}
          />
          <span
            aria-hidden
            className="absolute inset-0 hidden sm:block lg:hidden"
            style={{ background: 'linear-gradient(90deg, rgba(255,248,232,.95) 0%, rgba(255,248,232,.8) 40%, rgba(255,248,232,0) 70%)' }}
          />
        </div>
        <div className="relative h-full flex flex-col justify-center px-5 pt-4 pb-5 sm:pl-10 sm:pr-4 sm:py-6 lg:pl-[7%] sm:max-w-[50%] lg:max-w-[39%]">
          <h1
            className="text-[2.2rem] sm:text-[3.2rem] xl:text-[4rem] leading-[1] font-bold tracking-tight"
            style={{ ...SERIF, color: '#0E2A18', textShadow: '0 1px 12px rgba(255,248,230,.7)' }}
          >
            My Family
          </h1>
          <p
            className="mt-2.5 sm:mt-3 text-[15px] sm:text-[16px] xl:text-[17px] leading-snug"
            style={{ color: '#1E2B22', textShadow: '0 1px 10px rgba(255,248,230,.85)' }}
          >
            Your children's Kids View, the people in your household, and your private Family Ka Link.
          </p>
          <div className="mt-2">
            <AskAdminTitleLink />
          </div>
        </div>
      </header>

      {pageOk ? <Notice tone="ok">{pageOk}</Notice> : null}
      {pageError ? <Notice tone="error">{pageError}</Notice> : null}

      {loading ? (
        <div role="status" aria-label="Loading your family">
          <RosterSkeleton />
        </div>
      ) : null}

      {!loading && error ? (
        <section className="rounded-3xl border border-rose-200 bg-rose-50/60 p-6 space-y-3">
          <h2 className="text-xl font-semibold text-rose-900" style={SERIF}>
            We couldn't load your household
          </h2>
          <p className="text-[15px] text-rose-900/90 leading-relaxed">{error}</p>
          {errorCode === 'unlinked' || errorCode === 'empty' || errorCode === 'conflict' ? (
            <p className="text-[15px] text-rose-900/80 leading-relaxed">
              You can still add a child with <strong>Add to Family</strong> or under{' '}
              <Link to="/settings?tab=personal" className="font-semibold underline underline-offset-2">
                Settings → Profile
              </Link>
              . Staff can fix household links on Members → Family &amp; Access.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="h-11 px-4 rounded-xl border border-rose-300 bg-white text-rose-900 font-semibold text-[15px] inline-flex items-center gap-2"
            >
              <RefreshCw size={16} aria-hidden />
              Try again
            </button>
            <button type="button" onClick={() => openAdd('child')} className={PRIMARY_BTN}>
              <Plus size={18} aria-hidden />
              Add to Family
            </button>
          </div>
        </section>
      ) : null}

      {!loading && summary ? (
        <>
          {/* ------------------------------ Stat strip ------------------------------ */}
          <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto] items-stretch">
            <StatTile icon="/family/stat-household.webp" label="Household" value={`${memberCount} ${memberCount === 1 ? 'Person' : 'People'}`} />
            <StatTile icon="/family/stat-children.webp" label="Children" value={childCount} />
            <StatTile icon="/family/stat-points.webp" label="Total Points" value={totalPoints} />
            <StatTile icon="/family/stat-bucks.webp" label="PLCC Bucks" value={totalBucks} />
            <StatTile icon="/family/stat-badges.webp" label="Badges Earned" value={`${badgesEarned} / ${badgesTotal}`} />
            <button
              type="button"
              onClick={() => openAdd('child')}
              className="min-h-[64px] px-6 rounded-[20px] text-white text-[17px] font-semibold inline-flex items-center justify-center gap-2.5 self-center xl:h-[64px] transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-700 whitespace-nowrap"
              style={{ background: FAM.green, boxShadow: '0 8px 18px rgba(31,98,48,.28)' }}
            >
              <UserPlus size={22} aria-hidden />
              Add to Family
            </button>
          </div>

          {/* ------------------------------ Three columns ------------------------------ */}
          <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(0,1fr)] items-start">
            {/* Children */}
            <section aria-labelledby="kids-heading" className={`${CARD_CLS} p-3 sm:p-4 min-w-0`} style={cardStyle}>
              <div className="flex items-center justify-between gap-2 px-1 pb-3">
                <h2 id="kids-heading" className="flex items-center gap-2.5 text-[1.55rem] leading-tight font-semibold" style={{ ...SERIF, color: FAM.ink }}>
                  <Users size={26} className="text-amber-600" aria-hidden />
                  Your Children
                </h2>
                <span className="rounded-full px-3 py-1 text-[14px] font-semibold" style={{ background: '#F2EBDD', color: FAM.ink }}>
                  {childCount} {childCount === 1 ? 'Child' : 'Children'}
                </span>
              </div>
              {childCount > 0 ? (
                <ul className="space-y-4">
                  {summary.dependents.map((dep) => {
                    const kid = kidByName.get(nameKey(dep.displayName));
                    return (
                      <KidCard
                        key={dep.membershipId}
                        dep={dep}
                        kid={kid}
                        stats={kid ? kidStats[kid.id] : null}
                        busy={removingId === dep.membershipId}
                        themeSaving={themeSavingId === kid?.id}
                        onTheme={(t) => kid && void changeKidTheme(kid, t)}
                        onEdit={() => kid && startEdit(kid)}
                        onRemove={() => void removePerson(dep.membershipId, dep.displayName)}
                      />
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-[20px] bg-white border p-6 text-center space-y-2" style={{ borderColor: FAM.line }}>
                  <img src={THEME_ART.soft_garden.avatar} alt="" className="w-20 h-20 rounded-full object-cover mx-auto" />
                  <p className="text-[17px] font-semibold" style={{ color: FAM.ink }}>
                    No children on your family record yet.
                  </p>
                  <p className="text-[15px]" style={{ color: FAM.muted }}>
                    Add one to give them their own Kids View with points, badges and PLCC Bucks.
                  </p>
                </div>
              )}
            </section>

            {/* Add another child */}
            <AddChildCard onAdd={() => openAdd('child')} />

            {/* Household + Ka Link */}
            <div className="space-y-5 lg:col-span-2 xl:col-span-1 grid lg:grid-cols-2 xl:grid-cols-1 lg:gap-5 lg:space-y-0 xl:space-y-5 xl:block">
              <section aria-labelledby="household-heading" className={`${CARD_CLS} p-4 sm:p-5`} style={cardStyle}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-full inline-flex items-center justify-center shrink-0" style={{ background: '#E8F1D9' }}>
                      <Home size={22} className="text-emerald-700" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <h2 id="household-heading" className="text-[1.45rem] leading-tight font-semibold break-words" style={{ ...SERIF, color: FAM.ink }}>
                        {householdTitle}
                      </h2>
                      <p className="text-[14px]" style={{ color: FAM.muted }}>
                        {memberCount === 1 ? 'Just you so far' : `${memberCount} People`}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-full bg-white shadow-sm">
                    <RowMenu
                      label="Household options"
                      items={[
                        { label: 'Add an adult', icon: <UserPlus size={17} aria-hidden />, onSelect: () => openAdd('adult') },
                        { label: 'Add a child', icon: <Baby size={17} aria-hidden />, onSelect: () => openAdd('child') },
                      ]}
                    />
                  </div>
                </div>
                <ul className="mt-3 divide-y" style={{ borderColor: FAM.line }}>
                  <li className="flex items-center gap-3 py-2.5" style={{ borderColor: FAM.line }}>
                    <Avatar name={summary.self.displayName} tone="self" size={48} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold truncate" style={{ color: FAM.ink }}>
                        {titleCase(cleanName(summary.self.displayName))}
                      </span>
                      <span className="block text-[14px]" style={{ color: FAM.muted }}>
                        You
                      </span>
                    </span>
                  </li>
                  {summary.adults.map((adult) => (
                    <li key={adult.membershipId} className="flex items-center gap-3 py-2.5" style={{ borderColor: FAM.line }}>
                      <Avatar name={adult.displayName} tone="adult" size={48} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-semibold truncate" style={{ color: FAM.ink }}>
                          {cleanName(adult.displayName)}
                        </span>
                        <span className="block text-[14px]" style={{ color: FAM.muted }}>
                          {relationshipLabel(adult.relationship) || 'Adult'}
                          {adult.duplicate ? <span className="text-rose-700 font-medium"> · looks like a duplicate of you</span> : null}
                        </span>
                      </span>
                      {removingId === adult.membershipId ? (
                        <Loader2 size={18} className="animate-spin text-gray-400 mx-3" aria-label="Removing" />
                      ) : (
                        <RowMenu
                          label={`Options for ${cleanName(adult.displayName)}`}
                          items={[
                            {
                              label: 'Remove from household',
                              icon: <Trash2 size={17} aria-hidden />,
                              danger: true,
                              onSelect: () => void removePerson(adult.membershipId, adult.displayName),
                            },
                          ]}
                        />
                      )}
                    </li>
                  ))}
                  {summary.dependents.map((dep) => {
                    const kid = kidByName.get(nameKey(dep.displayName));
                    const office = Boolean(kid?.guardianOnly);
                    const nm = cleanName(dep.displayName) || 'Child';
                    return (
                      <li key={dep.membershipId} className="flex items-center gap-3 py-2.5" style={{ borderColor: FAM.line }}>
                        <img src={THEME_ART[kid?.kidsTheme || 'soft_garden'].avatar} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] font-semibold truncate" style={{ color: FAM.ink }}>
                            {nm}
                          </span>
                          <span className="block text-[14px]" style={{ color: FAM.muted }}>
                            Child{kid?.age ? ` • Age ${kid.age}` : ''}
                          </span>
                        </span>
                        {office ? null : removingId === dep.membershipId ? (
                          <Loader2 size={18} className="animate-spin text-gray-400 mx-3" aria-label="Removing" />
                        ) : (
                          <RowMenu
                            label={`Options for ${nm}`}
                            items={[
                              ...(kid ? [{ label: 'Edit details', icon: <Pencil size={17} aria-hidden />, onSelect: () => startEdit(kid) }] : []),
                              { label: 'Remove from family', icon: <Trash2 size={17} aria-hidden />, danger: true, onSelect: () => void removePerson(dep.membershipId, dep.displayName) },
                            ]}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section
                aria-labelledby="huddle-heading"
                className="relative overflow-hidden rounded-[24px] text-white p-5 sm:p-6"
                style={{
                  background: 'radial-gradient(120% 90% at 100% 0%, rgba(232,181,58,.18) 0%, rgba(232,181,58,0) 55%), linear-gradient(160deg, #164A2B 0%, #0F3520 100%)',
                  boxShadow: '0 14px 30px rgba(15,53,32,.25)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 id="huddle-heading" className="flex items-center gap-2.5 text-[1.5rem] leading-tight font-semibold" style={SERIF}>
                    <Video size={28} fill={FAM.gold} stroke={FAM.gold} aria-hidden />
                    Family Ka Link
                  </h2>
                  {huddleLive ? (
                    <span className="shrink-0 inline-flex items-center gap-2 rounded-full bg-white/10 ring-1 ring-white/25 px-3 py-1 text-[13px] font-semibold">
                      <span className="relative flex w-2.5 h-2.5">
                        <span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-75 motion-reduce:hidden" />
                        <span className="relative w-2.5 h-2.5 rounded-full bg-red-500" />
                      </span>
                      Live{huddleCount > 0 ? ` with ${huddleCount}` : ''}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-[15px] text-white/85 leading-relaxed">
                  Private live video for the adults in your household. Guests join with a link. Children aren't on camera, and nothing is recorded.
                </p>
                {!huddleConfigured ? (
                  <p className="mt-4 text-[14px] text-white/70">Family Ka Link isn't switched on yet. Check back soon.</p>
                ) : (
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setHuddleMode(huddleLive ? 'join' : 'start')}
                      className="h-12 px-3 rounded-xl text-[#1F2A10] font-bold text-[15px] inline-flex items-center justify-center gap-2 hover:brightness-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#e6c766]/50"
                      style={{ background: 'linear-gradient(180deg,#F8D45C,#E8B53A)' }}
                    >
                      {huddleLive ? <Users size={18} aria-hidden /> : <Radio size={18} aria-hidden />}
                      {huddleLive ? 'Join Meeting' : 'Start Meeting'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void shareInvite()}
                      disabled={shareBusy}
                      className="h-12 px-3 rounded-xl border-2 border-white/70 text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 hover:bg-white/10 disabled:opacity-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30"
                    >
                      {shareBusy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Link2 size={18} aria-hidden />}
                      Guest Link
                    </button>
                  </div>
                )}
                {shareMsg ? <p role="status" className="mt-3 text-[13px] text-emerald-200">{shareMsg}</p> : null}
                {shareError ? <p role="alert" className="mt-3 text-[13px] text-rose-200">{shareError}</p> : null}
              </section>
            </div>
          </div>
        </>
      ) : null}

      {/* ------------------------------ Add dialog ------------------------------ */}
      {addOpen ? (
        <Dialog title="Add to your family" onClose={() => !formBusy && setAddOpen(false)}>
          <div role="tablist" aria-label="Who are you adding?" className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-gray-100">
            {([
              { key: 'child', label: 'A child', icon: Baby },
              { key: 'adult', label: 'An adult', icon: UserPlus },
            ] as const).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={addMode === key}
                onClick={() => {
                  setAddMode(key);
                  setFormError(null);
                }}
                className={`h-11 rounded-xl inline-flex items-center justify-center gap-2 text-[15px] font-semibold transition-colors ${
                  addMode === key ? 'bg-white text-[#0d1a14] shadow-sm' : 'text-gray-500 hover:text-[#0d1a14]'
                }`}
              >
                <Icon size={17} aria-hidden />
                {label}
              </button>
            ))}
          </div>
          {formError ? <Notice tone="error">{formError}</Notice> : null}

          {addMode === 'child' ? (
            <form
              role="tabpanel"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void addChild();
              }}
            >
              <p className="text-[15px] text-gray-600">No email, phone or sign-up needed. Children stay on your family record only.</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[14px] font-medium text-gray-600 mb-1.5">First name</span>
                  <input value={childFirst} onChange={(e) => setChildFirst(e.target.value)} autoComplete="off" className={`${INPUT} w-full`} />
                </label>
                <label className="block">
                  <span className="block text-[14px] font-medium text-gray-600 mb-1.5">Last name</span>
                  <input value={childLast} onChange={(e) => setChildLast(e.target.value)} autoComplete="off" className={`${INPUT} w-full`} />
                </label>
              </div>
              <label className="block w-28">
                <span className="block text-[14px] font-medium text-gray-600 mb-1.5">Age</span>
                <input inputMode="numeric" value={childAge} onChange={(e) => setChildAge(e.target.value)} className={`${INPUT} w-full`} />
              </label>
              <div>
                <p className="text-[14px] font-medium text-gray-600 mb-1.5">Kids View look</p>
                <ThemePicker value={childTheme} onChange={setChildTheme} name="Kids View look" />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={!childFirst.trim() || formBusy} className={PRIMARY_BTN}>
                  {formBusy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Plus size={18} aria-hidden />}
                  Add child
                </button>
                <button type="button" onClick={() => setAddOpen(false)} className={GHOST_BTN}>
                  Cancel
                </button>
              </div>
              <p className="text-[13px] text-gray-500">Typed an age of 18 or over? They'll be added as an adult instead.</p>
            </form>
          ) : (
            <form
              role="tabpanel"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void addAdult();
              }}
            >
              <p className="text-[15px] text-gray-600">Add a spouse or another adult who lives with you. They can join the Family Ka Link.</p>
              <label className="block">
                <span className="block text-[14px] font-medium text-gray-600 mb-1.5">Full name</span>
                <input value={adultName} onChange={(e) => setAdultName(e.target.value)} autoComplete="off" className={`${INPUT} w-full`} />
              </label>
              <label className="block">
                <span className="block text-[14px] font-medium text-gray-600 mb-1.5">Relationship</span>
                <select
                  value={adultRelationship}
                  onChange={(e) => setAdultRelationship(e.target.value === 'other' ? 'other' : 'spouse')}
                  className={`${INPUT} w-full`}
                >
                  <option value="spouse">Spouse</option>
                  <option value="other">Other adult</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={!adultName.trim() || formBusy} className={PRIMARY_BTN}>
                  {formBusy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Plus size={18} aria-hidden />}
                  Add to household
                </button>
                <button type="button" onClick={() => setAddOpen(false)} className={GHOST_BTN}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </Dialog>
      ) : null}

      {/* ------------------------------ Edit dialog ------------------------------ */}
      {editKid ? (
        <Dialog title="Edit child's details" onClose={() => !formBusy && setEditKid(null)}>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveEdit();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-[14px] font-medium text-gray-600 mb-1.5">First name</span>
                <input value={editFirst} onChange={(e) => setEditFirst(e.target.value)} autoComplete="off" className={`${INPUT} w-full`} />
              </label>
              <label className="block">
                <span className="block text-[14px] font-medium text-gray-600 mb-1.5">Last name</span>
                <input value={editLast} onChange={(e) => setEditLast(e.target.value)} autoComplete="off" className={`${INPUT} w-full`} />
              </label>
            </div>
            <label className="block w-28">
              <span className="block text-[14px] font-medium text-gray-600 mb-1.5">Age</span>
              <input inputMode="numeric" value={editAge} onChange={(e) => setEditAge(e.target.value)} className={`${INPUT} w-full`} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!editFirst.trim() || formBusy} className={PRIMARY_BTN}>
                {formBusy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Pencil size={17} aria-hidden />}
                Save details
              </button>
              <button type="button" onClick={() => setEditKid(null)} className={GHOST_BTN}>
                Cancel
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}

      {huddleMode ? (
        <FamilyVoiceHuddle
          mode={huddleMode}
          householdName={summary?.householdName || null}
          onClose={() => {
            setHuddleMode(null);
            void refreshHuddleStatus();
          }}
        />
      ) : null}
    </div>
  );
}
