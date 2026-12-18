import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Baby,
  BookOpen,
  CalendarCheck,
  Award,
  Flame,
  Loader2,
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
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('input, button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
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
    <div role="radiogroup" aria-label={name} className="grid grid-cols-2 gap-2">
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
            className={`min-h-[52px] px-2 py-2 rounded-2xl border-2 inline-flex items-center gap-2 text-[14px] font-semibold whitespace-nowrap transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-burgundy/30 ${
              on ? 'border-[#C9A35A] bg-white text-[#0d1a14] shadow-sm' : 'border-transparent bg-black/[.04] text-gray-600 hover:bg-black/[.07]'
            }`}
          >
            <img src={THEME_ART[opt.value].avatar} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
            {opt.label}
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
  const ageText = kid?.age ? `Age ${kid.age}` : relationshipLabel(dep.relationship) || 'Child';
  const office = Boolean(kid?.guardianOnly);
  const tiles = [
    { label: 'Streak', value: stats ? stats.stats.weekStreak : '–', icon: <Flame size={15} className="text-orange-500" aria-hidden /> },
    { label: 'Points', value: stats ? stats.stats.lifetimePoints : '–', icon: <Star size={15} className="text-amber-500" aria-hidden /> },
    {
      label: 'Bucks',
      value: stats?.bucks ? stats.bucks.balance : typeof kid?.bucksBalance === 'number' ? kid.bucksBalance : '–',
      icon: <img src="/images/awc-bucks/coin-64.png" width={15} height={15} alt="" />,
    },
    { label: 'Level', value: stats ? stats.level.level : '–', icon: <Sparkles size={15} className="text-violet-500" aria-hidden /> },
  ];

  return (
    <li className="rounded-3xl bg-white shadow-sm ring-1 ring-black/5 overflow-hidden flex flex-col">
      <div className="relative h-24 sm:h-28">
        <img src={art.hero} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: art.focus }} />
        <span className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" aria-hidden />
        {!office ? (
          <div className="absolute top-1.5 right-1.5 rounded-full bg-white/90">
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
      <div className="px-5 pb-5 relative flex-1 flex flex-col">
        <div className="flex items-start gap-3">
          <img
            src={art.avatar}
            alt=""
            className="w-20 h-20 -mt-10 rounded-full object-cover shrink-0"
            style={{ border: `4px solid ${art.ring}`, boxShadow: '0 6px 16px rgba(0,0,0,.15)' }}
          />
          <div className="min-w-0 pt-2.5">
            <h3 className="text-[1.35rem] leading-tight font-semibold text-[#0d1a14] break-words" style={SERIF}>
              {name}
            </h3>
            <p className="text-[14px] text-gray-500">
              {ageText}
              {stats ? ` · ${stats.level.title}` : ''}
              {busy ? <Loader2 size={14} className="inline ml-2 animate-spin" aria-label="Working" /> : null}
            </p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-4 gap-1.5">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-2xl bg-[#f8f4eb] px-1 py-2 text-center">
              <dt className="flex items-center justify-center gap-1 text-[12px] font-medium text-gray-500">
                {t.icon}
                {t.label}
              </dt>
              <dd className="text-lg font-semibold text-[#0d1a14] tabular-nums">{t.value}</dd>
            </div>
          ))}
        </dl>

        {kid ? (
          <>
            <Link
              to={`/family/kids/${kid.id}`}
              className="mt-4 h-12 rounded-xl bg-[#0d1a14] text-[#f3dc95] inline-flex items-center justify-center gap-2 text-[15px] font-semibold hover:bg-[#16251f] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-burgundy"
            >
              <Sparkles size={17} aria-hidden />
              Open {name.split(' ')[0]}'s Kids View
            </Link>
            <div className="mt-3">
              <p className="text-[13px] font-medium text-gray-500 mb-1.5">Kids View look</p>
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

function AddChildTile({ onAdd }: { onAdd: () => void }) {
  const steps = [
    { icon: <CalendarCheck size={18} className="text-emerald-700" aria-hidden />, title: 'Check in on Sunday', text: 'Their QR at the Kids desk earns points.' },
    { icon: <BookOpen size={18} className="text-violet-700" aria-hidden />, title: 'Reveal the Word', text: `The daily Bible word game earns ${REVEAL_REWARD} Bucks.` },
    { icon: <Award size={18} className="text-amber-600" aria-hidden />, title: 'Badges and levels', text: '13 badges to unlock, Seedling to Legend.' },
  ];
  return (
    <li className="rounded-3xl bg-white/60 ring-1 ring-black/5 border-2 border-dashed border-[#d9cba6] overflow-hidden flex flex-col">
      <button
        type="button"
        onClick={onAdd}
        className="group relative h-24 sm:h-28 w-full overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-burgundy"
        aria-label="Add another child"
      >
        <img src={THEME_ART.adventure.hero} alt="" className="absolute inset-0 w-full h-full object-cover opacity-80 transition-transform duration-300 group-hover:scale-105" style={{ objectPosition: THEME_ART.adventure.focus }} />
        <span className="absolute inset-0 bg-[#0d1a14]/35" aria-hidden />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-14 h-14 rounded-full bg-white/95 text-burgundy inline-flex items-center justify-center shadow-lg">
            <Plus size={28} aria-hidden />
          </span>
        </span>
      </button>
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="text-[1.35rem] leading-tight font-semibold text-[#0d1a14]" style={SERIF}>
          Add another child
        </h3>
        <p className="mt-1 text-[14px] text-gray-600">Their own Kids View, no sign-up needed.</p>
        <p className="mt-4 text-[13px] font-medium text-gray-500">How kids grow in Kids View</p>
        <ul className="mt-2 space-y-2">
          {steps.map((st) => (
            <li key={st.title} className="flex gap-3">
              <span className="w-8 h-8 rounded-xl bg-[#f8f4eb] inline-flex items-center justify-center shrink-0">{st.icon}</span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-[#16251f]">{st.title}</span>
                <span className="block text-[13px] text-gray-500 leading-snug truncate">{st.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-4">
          <button type="button" onClick={onAdd} className={`${GHOST_BTN} w-full`}>
            <Baby size={18} aria-hidden />
            Add a child
          </button>
        </div>
      </div>
    </li>
  );
}

function RosterSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 animate-pulse" aria-hidden>
      {[0, 1].map((n) => (
        <div key={n} className="rounded-3xl bg-white h-80 ring-1 ring-black/5" />
      ))}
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

  return (
    <div className="px-4 pt-6 pb-24 sm:px-6 max-w-6xl mx-auto space-y-6 bg-[#f8f4eb]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-4xl sm:text-[2.75rem] leading-tight font-semibold text-[#0d1a14]" style={SERIF}>
              My Family
            </h1>
            <AskAdminTitleLink />
          </div>
          <p className="text-base text-gray-600 leading-relaxed max-w-prose">
            Your children's Kids View, the people in your household, and your private Family Ka Link.
          </p>
        </div>
        {!loading ? (
          <button type="button" onClick={() => openAdd('child')} className={PRIMARY_BTN}>
            <Plus size={18} aria-hidden />
            Add to family
          </button>
        ) : null}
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
              You can still add a child with <strong>Add to family</strong> or under{' '}
              <Link to="/settings?tab=personal" className="font-semibold underline underline-offset-2">
                Settings → Profile
              </Link>
              . Staff can fix household links on Members → Family &amp; Access.
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void load()}
            className="h-11 px-4 rounded-xl border border-rose-300 bg-white text-rose-900 font-semibold text-[15px] inline-flex items-center gap-2"
          >
            <RefreshCw size={16} aria-hidden />
            Try again
          </button>
        </section>
      ) : null}

      {!loading && summary ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
          {/* ----------------------------- Children ----------------------------- */}
          <section aria-labelledby="kids-heading" className="space-y-4 min-w-0">
            <h2 id="kids-heading" className="text-[1.6rem] leading-tight font-semibold text-[#0d1a14]" style={SERIF}>
              Your children
            </h2>
            {summary.dependents.length > 0 ? (
              <ul className="grid gap-5 sm:grid-cols-2">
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
                {summary.dependents.length % 2 === 1 ? <AddChildTile onAdd={() => openAdd('child')} /> : null}
              </ul>
            ) : (
              <div className="rounded-3xl bg-white ring-1 ring-black/5 overflow-hidden">
                <img src={THEME_ART.soft_garden.hero} alt="" className="w-full h-28 object-cover" style={{ objectPosition: '60% 50%' }} />
                <div className="p-6 space-y-3">
                  <p className="text-[17px] font-semibold text-[#0d1a14]">No children on your family record yet.</p>
                  <p className="text-[15px] text-gray-600">Add one to give them their own Kids View with points, badges and PLCC Bucks. No email or sign-up needed.</p>
                  <button type="button" onClick={() => openAdd('child')} className={PRIMARY_BTN}>
                    <Baby size={18} aria-hidden />
                    Add a child
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* ----------------------------- Side column ----------------------------- */}
          <div className="space-y-5">
            <section aria-labelledby="household-heading" className="rounded-3xl bg-white ring-1 ring-black/5 shadow-sm p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 id="household-heading" className="text-[1.4rem] leading-tight font-semibold text-[#0d1a14] break-words" style={SERIF}>
                    {householdTitle}
                  </h2>
                  <p className="text-[14px] text-gray-500 mt-0.5">{memberCount === 1 ? 'Just you so far' : `${memberCount} people`}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openAdd('adult')}
                  aria-label="Add an adult"
                  className="w-11 h-11 rounded-full inline-flex items-center justify-center bg-[#f8f4eb] text-burgundy hover:bg-[#efe6d2]"
                >
                  <UserPlus size={19} aria-hidden />
                </button>
              </div>
              <ul className="mt-3 divide-y divide-gray-100">
                <li className="flex items-center gap-3 py-2.5">
                  <Avatar name={summary.self.displayName} tone="self" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold text-[#16251f] truncate">{titleCase(cleanName(summary.self.displayName))}</span>
                    <span className="block text-[13px] text-gray-500">You</span>
                  </span>
                </li>
                {summary.adults.map((adult) => (
                  <li key={adult.membershipId} className="flex items-center gap-3 py-2.5">
                    <Avatar name={adult.displayName} tone="adult" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-semibold text-[#16251f] truncate">{cleanName(adult.displayName)}</span>
                      <span className="block text-[13px] text-gray-500">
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
              </ul>
            </section>

            <section
              aria-labelledby="huddle-heading"
              className="relative overflow-hidden rounded-3xl text-white p-5 shadow-lg"
              style={{
                background:
                  'radial-gradient(110% 90% at 90% 0%, rgba(201,162,39,0.22) 0%, rgba(201,162,39,0) 55%), linear-gradient(160deg, #112019 0%, #101814 100%)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 id="huddle-heading" className="text-[1.4rem] leading-tight font-semibold" style={SERIF}>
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
              <p className="mt-1.5 text-[14px] text-white/75 leading-relaxed">
                Private live video for the adults in your household. Guests join with a link. Children aren't on camera, and nothing is recorded.
              </p>
              {!huddleConfigured ? (
                <p className="mt-4 text-[14px] text-white/70">Family Ka Link isn't switched on yet. Check back soon.</p>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setHuddleMode(huddleLive ? 'join' : 'start')}
                    className="h-12 px-3 rounded-xl bg-[#C9A35A] text-[#101814] font-bold text-[14px] inline-flex items-center justify-center gap-1.5 hover:bg-[#d8b33a] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#e6c766]/50"
                  >
                    {huddleLive ? <Users size={17} aria-hidden /> : <Radio size={17} aria-hidden />}
                    {huddleLive ? 'Join' : 'Start'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void shareInvite()}
                    disabled={shareBusy}
                    className="h-12 px-3 rounded-xl border border-white/30 text-white font-semibold text-[14px] inline-flex items-center justify-center gap-1.5 hover:bg-white/10 disabled:opacity-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30"
                  >
                    {shareBusy ? <Loader2 size={17} className="animate-spin" aria-hidden /> : <Share2 size={17} aria-hidden />}
                    Guest link
                  </button>
                </div>
              )}
              {shareMsg ? <p role="status" className="mt-3 text-[13px] text-emerald-200">{shareMsg}</p> : null}
              {shareError ? <p role="alert" className="mt-3 text-[13px] text-rose-200">{shareError}</p> : null}
            </section>
          </div>
        </div>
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
