import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'react-qr-code';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Gamepad2,
  Home,
  Loader2,
  Lock,
  Palette,
  CalendarCheck,
  Award,
  Sprout,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  fetchKidsView,
  KIDS_THEME_OPTIONS,
  ParentDependentError,
  updateParentDependent,
  type KidsTheme,
  type KidsViewData,
} from '../../lib/parentDependentsClient';
import { KidsBadgeGrid, NewBadgeCelebration } from '../../components/kids/KidsBadges';
import BucksPrizeShop from '../../components/kids/BucksPrizeShop';
import RevealTheWord from '../../components/kids/RevealTheWord';
import BucksWalletCard from '../../components/kids/BucksWalletCard';

/* ------------------------------------------------------------------ */
/* Two looks, one layout: Soft Garden (girls) and Adventure (boys).    */
/* Artwork is cropped from the approved mockups in /public/kids-view.  */
/* ------------------------------------------------------------------ */

const ART = (name: string) => `/kids-view/${name}.webp`;

type Look = {
  dark: boolean;
  page: string;
  sidebar: string;
  sidebarBorder: string;
  sideInk: string;
  navActive: string;
  navActiveInk: string;
  navIcon: string[];
  heading: string;
  ink: string;
  muted: string;
  card: string;
  cardBorder: string;
  accent: string;
  accentInk: string;
  go: string;
  track: string;
  stats: string[];
  verse: string;
  journey: string;
  path: string;
  bars: string[];
  hero: string;
  heroFocus: string;
  avatar: string;
  avatarRing: string;
  sidebarArt: string;
  art: {
    stat: [string, string, string, string];
    seedling: string;
    summit: string;
    calendar: string;
    badges: [string, string, string];
    chest: string;
  };
  ctaBucks: string;
  bucksLayout: 'side' | 'stacked';
  points: 'wide' | 'quarter';
};

const LOOKS: Record<KidsTheme, Look> = {
  soft_garden: {
    dark: false,
    page: 'linear-gradient(160deg,#FBEAEA 0%,#F8EEF1 45%,#F3EDF6 100%)',
    sidebar: 'linear-gradient(180deg,#E3EDDD 0%,#D8E2CE 100%)',
    sidebarBorder: 'rgba(255,255,255,.85)',
    sideInk: '#3B1F52',
    navActive: '#FFF6E8',
    navActiveInk: '#3B1F52',
    navIcon: ['#4E9A5E', '#B0563F', '#7E4FC0', '#D99A21', '#D9A21F', '#3E9A66', '#3F7D4C'],
    heading: '#3B1F52',
    ink: '#2B1C3D',
    muted: '#6A5880',
    card: 'linear-gradient(180deg,#FFF9F7 0%,#FCEFEF 100%)',
    cardBorder: 'rgba(255,255,255,.9)',
    accent: '#7E4FC0',
    accentInk: '#FFFFFF',
    go: '#3E8E5C',
    track: '#F1E8FB',
    stats: [
      'linear-gradient(180deg,#FDEDE6,#F9E2DA)',
      'linear-gradient(180deg,#E6F2E8,#D9EADD)',
      'linear-gradient(180deg,#FEF3DC,#FBE9C6)',
      'linear-gradient(180deg,#F1E9FC,#E6DAF8)',
    ],
    verse: 'linear-gradient(135deg,#F1E7FB 0%,#F7EFF6 55%,#E8F2E1 100%)',
    journey: 'linear-gradient(180deg,#F3F8EC 0%,#E3EFD6 100%)',
    path: '#9CC97F',
    bars: ['#C9B6F2', '#A8D5B0', '#F6D27A', '#F2A7B1', '#9FCBF0', '#C9A7EE', '#A8D5B0'],
    hero: ART('g-hero'),
    heroFocus: '55% 50%',
    avatar: ART('g-avatar'),
    avatarRing: '#FFFFFF',
    sidebarArt: ART('g-plants'),
    art: {
      stat: [ART('g-fire'), ART('g-star'), ART('g-coins'), ART('g-trophy')],
      seedling: ART('g-seedling'),
      summit: ART('g-tree'),
      calendar: ART('g-calendar'),
      badges: [ART('g-badge1'), ART('g-badge2'), ART('g-badge3')],
      chest: ART('g-chest'),
    },
    ctaBucks: 'My Rewards',
    bucksLayout: 'side',
    points: 'wide',
  },
  adventure: {
    dark: true,
    page: 'linear-gradient(180deg,#1B4E86 0%,#1A5A93 45%,#0F4C7E 100%)',
    sidebar: 'linear-gradient(180deg,#123E69 0%,#0B2F52 100%)',
    sidebarBorder: 'rgba(120,180,230,.25)',
    sideInk: '#FFFFFF',
    navActive: 'linear-gradient(180deg,#5FD6E6,#2FB3CB)',
    navActiveInk: '#0B2F52',
    navIcon: ['#F2B630', '#9CC9F2', '#B9C6F7', '#F2C14B', '#F2C14B', '#6FD3C6', '#F5A65B'],
    heading: '#14284A',
    ink: '#14284A',
    muted: '#4A5D75',
    card: 'linear-gradient(180deg,#F4F9FD 0%,#DCEBF8 100%)',
    cardBorder: 'rgba(255,255,255,.95)',
    accent: '#2A9FB8',
    accentInk: '#FFFFFF',
    go: '#2FA36A',
    track: '#D6E8F6',
    stats: [
      'linear-gradient(180deg,#FFE9E5,#FCDAD3)',
      'linear-gradient(180deg,#D7F3EE,#BDE8E1)',
      'linear-gradient(180deg,#FFF3DE,#FBE7C3)',
      'linear-gradient(180deg,#E6E3FD,#D6D3FA)',
    ],
    verse: 'linear-gradient(180deg,#E9F4FC 0%,#CFE6F6 100%)',
    journey: 'linear-gradient(180deg,#E6F3FC 0%,#CFE7C9 100%)',
    path: '#FFFFFF',
    bars: ['#36B6C5', '#F2C24B', '#7B5CD6', '#F2C24B', '#36B6C5', '#7B5CD6', '#36B6C5'],
    hero: ART('b-hero'),
    heroFocus: '68% 50%',
    avatar: ART('b-avatar'),
    avatarRing: '#F2C24B',
    sidebarArt: ART('b-lantern'),
    art: {
      stat: [ART('b-fire'), ART('b-star'), ART('b-coins'), ART('b-trophy')],
      seedling: ART('b-seedling'),
      summit: ART('b-mountain'),
      calendar: ART('b-calendar'),
      badges: [ART('b-badge1'), ART('b-badge2'), ART('b-badge3')],
      chest: ART('b-chest'),
    },
    ctaBucks: 'Earn Bucks',
    bucksLayout: 'stacked',
    points: 'quarter',
  },
};

const FONT = "'Fredoka', 'Manrope', ui-rounded, system-ui, sans-serif";
const CLAY =
  '0 14px 28px rgba(40,40,80,.12), 0 2px 4px rgba(40,40,80,.06), inset 0 2px 0 rgba(255,255,255,.75), inset 0 -5px 0 rgba(40,40,80,.05)';
const BTN =
  '0 6px 12px rgba(30,30,70,.22), inset 0 2px 0 rgba(255,255,255,.35), inset 0 -4px 0 rgba(0,0,0,.14)';

/* Soft edges so cropped art melts into its card instead of showing a box. */
const feather = (mask: string): React.CSSProperties => ({ maskImage: mask, WebkitMaskImage: mask });
const ROUND = feather('radial-gradient(closest-side, #000 72%, transparent 100%)');
const FADE_TOP = feather('linear-gradient(180deg, transparent 0%, #000 22%)');
const FADE_TOP_LEFT: React.CSSProperties = {
  ...feather('linear-gradient(180deg, transparent 0%, #000 25%), linear-gradient(90deg, transparent 0%, #000 25%)'),
  maskComposite: 'intersect',
  WebkitMaskComposite: 'source-in',
};

const LEVEL_TITLES = ['Seedling', 'Sprout', 'Explorer', 'Trailblazer', 'Champion', 'Hero', 'Legend'];

/* KJV (public domain) — rotates by week of the year. */
const VERSES: Array<{ text: string; ref: string }> = [
  { text: 'This is the day which the Lord hath made; we will rejoice and be glad in it.', ref: 'Psalm 118:24' },
  { text: 'Be strong and of a good courage… for the Lord thy God is with thee whithersoever thou goest.', ref: 'Joshua 1:9' },
  { text: 'I can do all things through Christ which strengtheneth me.', ref: 'Philippians 4:13' },
  { text: 'Thy word is a lamp unto my feet, and a light unto my path.', ref: 'Psalm 119:105' },
  { text: 'Children, obey your parents in the Lord: for this is right.', ref: 'Ephesians 6:1' },
  { text: 'The Lord is my shepherd; I shall not want.', ref: 'Psalm 23:1' },
  { text: 'Be ye kind one to another, tenderhearted, forgiving one another.', ref: 'Ephesians 4:32' },
  { text: 'What time I am afraid, I will trust in thee.', ref: 'Psalm 56:3' },
];

function verseOfTheWeek() {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), 0, 1);
  const week = Math.floor((now.getTime() - start) / (7 * 86_400_000));
  return VERSES[week % VERSES.length];
}

function shortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function useKidsFont() {
  useEffect(() => {
    const id = 'kids-view-font';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap';
    document.head.appendChild(link);
  }, []);
}

type Panel = 'checkin' | 'badges' | 'bucks' | 'challenge' | 'theme' | null;
type NavKey = 'world' | 'bible' | 'challenge' | 'badges' | 'bucks' | 'checkin' | 'theme';

const NAV: Array<{ key: NavKey; label: string; Icon: LucideIcon }> = [
  { key: 'world', label: 'My World', Icon: Home },
  { key: 'bible', label: 'My Bible', Icon: BookOpen },
  { key: 'challenge', label: 'Challenges', Icon: Gamepad2 },
  { key: 'badges', label: 'My Badges', Icon: Award },
  { key: 'bucks', label: 'PLCC Bucks', Icon: Coins },
  { key: 'checkin', label: 'Check-in', Icon: CalendarCheck },
  { key: 'theme', label: 'My Theme', Icon: Palette },
];

function Card({
  look,
  className = '',
  style,
  children,
  id,
}: {
  look: Look;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`relative overflow-hidden rounded-[26px] scroll-mt-4 ${className}`}
      style={{ background: look.card, boxShadow: CLAY, border: `2px solid ${look.cardBorder}`, color: look.ink, ...style }}
    >
      {children}
    </section>
  );
}

function CardTitle({ look, icon, children, right }: { look: Look; icon: React.ReactNode; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2.5 text-lg sm:text-xl font-semibold" style={{ color: look.heading }}>
        {icon}
        {children}
      </h2>
      {right}
    </div>
  );
}

function PillButton({
  look,
  color,
  onClick,
  children,
  expanded,
  className = '',
}: {
  look: Look;
  color: string;
  onClick: () => void;
  children: React.ReactNode;
  expanded?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full px-5 text-[15px] font-semibold text-white transition-transform hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
      style={{ background: color, boxShadow: BTN, outlineColor: look.heading }}
    >
      {children}
    </button>
  );
}

/* ----------------------------- Journey ------------------------------ */

function Journey({ look, level }: { look: Look; level: KidsViewData['level'] }) {
  const total = LEVEL_TITLES.length;
  const first = Math.max(0, Math.min(level.level - 2, total - 5));
  const shown = LEVEL_TITLES.slice(first, first + 5).map((title, i) => ({ n: first + i + 1, title }));
  const toNext = level.nextLevelAt != null ? level.nextLevelAt - level.points : 0;

  return (
    <Card look={look} id="kids-journey" className="p-5 sm:p-6 lg:col-span-7" style={{ background: look.journey }}>
      <CardTitle
        look={look}
        icon={<Sprout size={24} aria-hidden style={{ color: '#3E8E5C' }} />}
        right={
          <span className="text-xs sm:text-sm font-semibold px-3 py-1 rounded-full bg-white/70" style={{ color: look.muted }}>
            {level.nextLevelAt != null ? `${toNext} pts to ${LEVEL_TITLES[level.level] ?? 'next level'}` : 'Top level reached!'}
          </span>
        }
      >
        My Spiritual Growth Journey
      </CardTitle>

      <ol className="relative mt-5 grid grid-cols-5 items-end gap-1" aria-label={`Level ${level.level} of ${total}: ${level.title}`}>
        <span
          aria-hidden
          className="absolute left-[10%] right-[10%] top-[34px] sm:top-[42px] h-[6px] rounded-full"
          style={{ background: look.path, opacity: look.dark ? 0.9 : 1, borderTop: look.dark ? '2px dashed #9FB7CC' : undefined }}
        />
        {shown.map((s, i) => {
          const done = s.n < level.level;
          const current = s.n === level.level;
          const lastShown = i === shown.length - 1 && s.n === total;
          return (
            <li key={s.n} className="relative flex flex-col items-center text-center" aria-current={current ? 'step' : undefined}>
              {current ? (
                <img
                  src={look.art.seedling}
                  alt=""
                  className="w-[68px] h-[68px] sm:w-[84px] sm:h-[84px] object-cover rounded-full"
                  style={{ boxShadow: '0 0 0 4px rgba(255,214,90,.55), 0 0 22px rgba(255,210,80,.75)' }}
                />
              ) : lastShown ? (
                <span className="relative">
                  <img src={look.art.summit} alt="" className="w-[72px] h-[64px] sm:w-[92px] sm:h-[80px] object-cover" style={ROUND} />
                  {!done ? (
                    <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-white flex items-center justify-center shadow" style={{ color: '#6B7280' }}>
                      <Lock size={14} aria-hidden />
                    </span>
                  ) : null}
                </span>
              ) : (
                <span
                  className="w-[52px] h-[52px] sm:w-[60px] sm:h-[60px] rounded-full flex items-center justify-center mb-2"
                  style={{
                    background: done ? 'linear-gradient(180deg,#7BCB84,#3E9A55)' : 'linear-gradient(180deg,#F3F2F4,#D8D6DC)',
                    color: done ? '#FFFFFF' : '#6B6573',
                    boxShadow: BTN,
                  }}
                >
                  {done ? <Check size={26} strokeWidth={3} aria-hidden /> : <Lock size={22} aria-hidden />}
                </span>
              )}
              <span className="mt-1.5 max-w-full truncate text-[11px] sm:text-[15px] font-semibold leading-tight" style={{ color: look.heading }}>
                {s.title}
              </span>
              <span className="text-[10px] sm:text-xs font-medium" style={{ color: look.muted }}>
                Level {s.n}
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/* ---------------------------- Points chart -------------------------- */

function PointsHistory({ look, weeks, className, compact = false }: { look: Look; weeks: KidsViewData['weeklyPoints']; className: string; compact?: boolean }) {
  const max = Math.max(20, ...weeks.map((w) => w.points));
  const top = Math.ceil(max / 20) * 20;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(top * f));
  return (
    <Card look={look} className={`p-5 sm:p-6 ${className}`}>
      <CardTitle
        look={look}
        icon={<span aria-hidden className="flex items-end gap-[3px] h-6">{[10, 16, 22].map((h, i) => <span key={h} className="w-[6px] rounded-sm" style={{ height: h, background: look.bars[i * 2] }} />)}</span>}
        right={
          <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-white shadow-sm" style={{ color: look.muted }}>
            {compact ? `${weeks.length} wks` : `Last ${weeks.length} weeks`}
          </span>
        }
      >
        {compact ? 'My Points' : 'My Points History'}
      </CardTitle>
      <div className="mt-4 flex gap-2" role="img" aria-label={`Points by week: ${weeks.map((w) => `${shortDate(w.weekStart)} ${w.points}`).join(', ')}`}>
        <div className="relative w-7 h-40 text-[11px] font-medium" style={{ color: look.muted }} aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `calc(${(t / top) * 100}% - 0.5em)`, transform: 'none' }}>
              {t}
            </span>
          ))}
        </div>
        <div className="flex-1 min-w-0">
          <div className="relative h-40">
            {ticks.map((t) => (
              <span key={t} aria-hidden className="absolute inset-x-0 border-t" style={{ bottom: `${(t / top) * 100}%`, borderColor: look.dark ? '#BFD5E8' : '#EAD9DE' }} />
            ))}
            <div className="absolute inset-0 flex items-end gap-2 sm:gap-3 px-1">
              {weeks.map((w, i) => (
                <div key={w.weekStart} className="flex-1 h-full flex items-end justify-center">
                  <div
                    className="w-full max-w-[40px] rounded-t-[10px] rounded-b-[3px]"
                    title={`${w.points} points`}
                    style={{
                      height: `${(w.points / top) * 100}%`,
                      minHeight: 6,
                      background: look.bars[i % look.bars.length],
                      boxShadow: 'inset 0 2px 0 rgba(255,255,255,.55), inset 0 -3px 0 rgba(0,0,0,.08)',
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex gap-2 sm:gap-3 px-1">
            {weeks.map((w) => (
              <span key={w.weekStart} className="flex-1 min-w-0 text-center text-[10px] sm:text-[11px] font-medium whitespace-nowrap overflow-hidden" style={{ color: look.muted }}>
                {compact ? new Date(`${w.weekStart}T12:00:00`).getDate() : (<><span className="sm:hidden">{new Date(`${w.weekStart}T12:00:00`).getDate()}</span><span className="hidden sm:inline">{shortDate(w.weekStart)}</span></>)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------- Page ------------------------------- */

export default function KidsViewPage() {
  useKidsFont();
  const { childId = '' } = useParams<{ childId: string }>();
  const [data, setData] = useState<KidsViewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [themeBusy, setThemeBusy] = useState(false);
  const [themeError, setThemeError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [activeNav, setActiveNav] = useState<NavKey>('world');
  const panelRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchKidsView(childId));
    } catch (err) {
      setError(err instanceof ParentDependentError ? err.message : 'Could not load Kids View.');
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    void load();
  }, [load]);

  const theme: KidsTheme = data?.child.theme || 'soft_garden';
  const look = LOOKS[theme];
  const verse = useMemo(verseOfTheWeek, []);

  useEffect(() => {
    if (panel && panel !== 'theme') {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [panel]);

  const openPanel = (next: Panel) => setPanel((cur) => (cur === next ? null : next));

  const go = (key: NavKey) => {
    setActiveNav(key);
    const scroll = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (key === 'world') {
      setPanel(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (key === 'bible') {
      scroll('kids-verse');
    } else if (key === 'theme') {
      themeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      themeRef.current?.querySelector<HTMLButtonElement>('button[aria-checked="false"]')?.focus();
    } else {
      setPanel(key);
    }
  };

  const changeTheme = async (next: KidsTheme) => {
    if (!data || next === theme || themeBusy) return;
    setThemeBusy(true);
    setThemeError(null);
    const prev = data;
    setData({ ...data, child: { ...data.child, theme: next } });
    try {
      await updateParentDependent({ childId: data.child.id, kidsTheme: next });
    } catch (err) {
      setData(prev);
      setThemeError(err instanceof ParentDependentError ? err.message : 'Could not change the theme.');
    } finally {
      setThemeBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2" style={{ background: look.page, color: look.dark ? '#fff' : '#6A5880', fontFamily: FONT }}>
        <Loader2 className="animate-spin" size={20} aria-hidden />
        Loading Kids View…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen p-6 flex flex-col items-center justify-center gap-4" style={{ background: look.page, fontFamily: FONT }}>
        <p className="text-sm font-semibold text-rose-800 bg-white/80 rounded-xl px-4 py-2">{error || 'Child not found.'}</p>
        <Link to="/family" className="text-sm font-bold underline text-burgundy bg-white/80 rounded-xl px-4 py-2">
          Back to My Family
        </Link>
      </div>
    );
  }

  const { child, stats, weeklyPoints, card, badges, level, bucks } = data;
  const tone = { ink: look.ink, muted: look.muted, card: '#FFFFFF', accent: look.accent, accentInk: look.accentInk, track: look.track };
  const earned = badges?.filter((b) => b.earned).length ?? 0;
  const badgeTotal = badges?.length ?? 13;
  const balance = bucks?.balance ?? 0;

  const statCards = [
    { label: 'My Streak', value: String(stats.weekStreak), hint: stats.weekStreak === 1 ? 'week in a row' : 'weeks in a row' },
    { label: 'My Points', value: String(stats.lifetimePoints), hint: `+${stats.pointsThisWeek} this week` },
    { label: 'PLCC Bucks', value: bucks ? String(balance) : '0', hint: bucks ? `${bucks.totalEarned} earned in all` : 'Coming soon' },
    { label: 'My Badges', value: `${earned}/${badgeTotal}`, hint: 'badges earned' },
  ];

  const greetName = child.firstName.replace(/\([^)]*\)?|\)/g, ' ').trim().split(/\s+/)[0] || 'Friend';
  const sideInkMuted = look.dark ? 'rgba(255,255,255,.75)' : look.muted;

  return (
    <div className="min-h-screen p-2.5 sm:p-4 lg:p-5" style={{ background: look.page, color: look.ink, fontFamily: FONT }}>
      <div className="max-w-[1500px] mx-auto grid gap-4 lg:gap-5 lg:grid-cols-[236px_minmax(0,1fr)]">
        {/* ----------------------------- Sidebar ----------------------------- */}
        <aside
          className="relative overflow-hidden rounded-[28px] p-4 lg:p-5 lg:sticky lg:top-5 lg:self-start lg:min-h-[calc(100vh-40px)] flex flex-col"
          style={{ background: look.sidebar, boxShadow: CLAY, border: `2px solid ${look.sidebarBorder}`, color: look.sideInk }}
        >
          <div className="flex lg:flex-col items-center gap-3 lg:gap-2">
            <div className="hidden lg:flex items-center gap-2 self-start mb-2">
              <img src="/images/plcc-mark.png" alt="" className="w-10 h-10 object-contain" />
              <span className="text-2xl font-bold leading-[0.9]">
                PLCC
                <br />
                <span style={{ color: look.dark ? '#F2C24B' : look.sideInk }}>Kids</span>
              </span>
            </div>
            <img
              src={look.avatar}
              alt=""
              className="w-16 h-16 lg:w-[160px] lg:h-[160px] rounded-full object-cover shrink-0"
              style={{ border: `4px solid ${look.avatarRing}`, boxShadow: '0 10px 24px rgba(0,0,0,.18)' }}
            />
            <div className="min-w-0 lg:w-full lg:text-center">
              <h1 className="text-2xl lg:text-[28px] font-bold leading-tight break-words">Hi, {greetName}!</h1>
              <p className="text-xs font-medium" style={{ color: sideInkMuted }}>
                {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
                {child.age != null ? ` · Age ${child.age}` : ''}
              </p>
            </div>
          </div>

          <nav aria-label="Kids View" className="mt-4 lg:mt-5 -mx-1 overflow-x-auto lg:overflow-visible">
            <ul className="flex lg:flex-col gap-1.5 px-1 pb-1 lg:pb-0 w-max lg:w-auto">
              {NAV.map((n, i) => {
                const on = activeNav === n.key;
                return (
                  <li key={n.key}>
                    <button
                      type="button"
                      onClick={() => go(n.key)}
                      aria-current={on ? 'true' : undefined}
                      className="w-full min-h-[46px] flex items-center gap-3 rounded-2xl px-3 lg:px-4 text-[15px] lg:text-[17px] font-semibold whitespace-nowrap transition-colors"
                      style={
                        on
                          ? { background: look.navActive, color: look.navActiveInk, boxShadow: BTN }
                          : { color: look.sideInk, background: look.dark ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.25)' }
                      }
                    >
                      <n.Icon size={22} aria-hidden style={{ color: on && look.dark ? look.navActiveInk : look.navIcon[i] }} strokeWidth={2.4} />
                      {n.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <img src={look.sidebarArt} alt="" aria-hidden className="hidden lg:block mt-auto -mx-5 -mb-5 w-[calc(100%+40px)] max-w-none pt-6" style={FADE_TOP} />
        </aside>

        {/* ------------------------------ Main ------------------------------ */}
        <main className="min-w-0 space-y-4 lg:space-y-5">
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/family"
              className="min-h-[44px] inline-flex items-center gap-1 rounded-full px-3 sm:px-4 text-sm font-semibold whitespace-nowrap"
              style={{ background: look.dark ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.8)', color: look.dark ? '#FFFFFF' : look.heading, boxShadow: CLAY }}
            >
              <ChevronLeft size={16} aria-hidden />
              My Family
            </Link>
            <div
              ref={themeRef}
              role="radiogroup"
              aria-label="Kids View theme"
              className="flex rounded-full p-1 gap-1"
              style={{ background: look.dark ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.85)', boxShadow: CLAY }}
            >
              {KIDS_THEME_OPTIONS.map((opt) => {
                const on = opt.value === theme;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={themeBusy}
                    onClick={() => void changeTheme(opt.value)}
                    className="min-h-[40px] px-3 sm:px-4 rounded-full text-[13px] sm:text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-60"
                    style={on ? { background: look.accent, color: look.accentInk, boxShadow: BTN } : { color: look.dark ? '#FFFFFF' : look.muted }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          {themeError ? <p className="text-xs font-semibold text-rose-700 bg-white/80 rounded-lg px-3 py-1.5 w-fit">{themeError}</p> : null}

          {/* Hero + stats */}
          <div>
          <div className="relative">
          {look.dark ? (
            <img
              src={ART('b-crown')}
              alt=""
              aria-hidden
              className="hidden lg:block absolute z-10 pointer-events-none"
              style={{ left: '41.3%', top: '-12.3%', width: '4.8%', ...ROUND }}
            />
          ) : null}
          <div className="relative overflow-hidden rounded-[18px] sm:rounded-[28px]" style={{ boxShadow: CLAY }}>
            <img
              src={look.hero}
              alt="My Little World of Faith — Learn, grow and shine with Jesus!"
              className="block w-full h-auto object-cover"
              style={{ objectPosition: look.heroFocus }}
            />
          </div>
          </div>

          {/* Stats */}
          <div className={`relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 ${look.dark ? 'mt-3 lg:-mt-10 lg:px-3' : 'mt-4 lg:mt-5'}`}>
            {statCards.map((s, i) => (
              <section
                key={s.label}
                className="rounded-[24px] p-3 sm:p-4 flex items-center gap-3 sm:gap-4"
                style={{ background: look.stats[i], boxShadow: CLAY, border: '2px solid rgba(255,255,255,.9)' }}
              >
                <img src={look.art.stat[i]} alt="" className="w-14 h-14 sm:w-[76px] sm:h-[76px] rounded-2xl object-cover shrink-0" />
                <span className="flex flex-col min-w-0">
                  <span className="text-sm sm:text-lg font-semibold leading-tight" style={{ color: look.heading }}>
                    {s.label}
                  </span>
                  <span className="text-3xl sm:text-[40px] font-bold leading-none mt-0.5" style={{ color: look.heading }}>
                    {s.value}
                  </span>
                  <span className="sr-only">{s.hint}</span>
                </span>
              </section>
            ))}
          </div>
          </div>

          {/* Verse + Journey */}
          <div className="grid gap-4 lg:gap-5 lg:grid-cols-12">
            <Card look={look} id="kids-verse" className="lg:col-span-5 p-5 sm:p-6 min-h-[190px]" style={{ background: look.verse }}>
              {look.dark ? (
                <img src={ART('b-scenery')} alt="" aria-hidden className="absolute inset-y-0 right-0 h-full w-[46%] object-cover" style={{ maskImage: 'linear-gradient(90deg,transparent,#000 55%)', WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 55%)', opacity: 0.85 }} />
              ) : (
                <img src={ART('g-cross')} alt="" aria-hidden className="absolute bottom-0 right-2 h-[78%] max-h-[150px] w-auto" style={FADE_TOP_LEFT} />
              )}
              <div className="relative">
                <CardTitle look={look} icon={<BookOpen size={24} aria-hidden style={{ color: look.accent }} />}>
                  Verse of the Week
                </CardTitle>
                <blockquote className="mt-3 pr-[26%] sm:pr-[30%] text-xl sm:text-2xl font-semibold italic leading-snug" style={{ color: look.heading }}>
                  “{verse.text}”
                </blockquote>
                <span
                  className="inline-block mt-3 rounded-full px-4 py-1 text-sm font-semibold"
                  style={look.dark ? { background: 'linear-gradient(180deg,#FCD96A,#F2B630)', color: '#14284A' } : { background: '#E2D2F7', color: '#4A2C78' }}
                >
                  {verse.ref}
                </span>
              </div>
            </Card>
            <Journey look={look} level={level} />
          </div>

          {/* Check-ins / Badges / Bucks (+ Points on Adventure) */}
          <div className={`grid gap-4 lg:gap-5 sm:grid-cols-2 ${look.points === 'quarter' ? 'xl:grid-cols-4' : 'lg:grid-cols-3'}`}>
            <Card look={look} id="kids-checkin" className="p-5">
              <CardTitle look={look} icon={<CalendarCheck size={24} aria-hidden style={{ color: look.dark ? '#2A7FC4' : '#B0563F' }} />}>
                Check-ins
              </CardTitle>
              <div className="mt-3 flex items-center gap-3">
                <img src={look.art.calendar} alt="" className="w-[44%] max-w-[150px] h-auto" style={ROUND} />
                <dl className="flex-1 space-y-2">
                  <div className={look.dark ? 'rounded-2xl bg-white/80 px-3 py-2 text-center' : 'border-b pb-2'} style={{ borderColor: '#EAD9DE' }}>
                    <dt className="text-xs font-medium" style={{ color: look.muted }}>{look.dark ? 'All Check-ins' : 'All time'}</dt>
                    <dd className="text-xl font-bold" style={{ color: look.heading }}>{look.dark ? stats.totalCheckins : `${stats.totalCheckins} Check-ins`}</dd>
                  </div>
                  <div className={look.dark ? 'rounded-2xl bg-white/80 px-3 py-2 text-center' : ''}>
                    <dt className="text-xs font-medium" style={{ color: look.muted }}>{look.dark ? 'Weeks in a Row' : 'Last Check-in'}</dt>
                    <dd className="text-xl font-bold" style={{ color: look.heading }}>
                      {look.dark ? stats.weekStreak : shortDate(stats.lastCheckinAt)}
                    </dd>
                  </div>
                </dl>
              </div>
              <PillButton look={look} color={`linear-gradient(180deg,#5CC184,${look.go})`} onClick={() => openPanel('checkin')} expanded={panel === 'checkin'} className="mt-4 w-full">
                <Check size={18} strokeWidth={3} aria-hidden />
                Check In Now
              </PillButton>
            </Card>

            <Card look={look} id="kids-badges" className="p-5">
              <CardTitle
                look={look}
                icon={<Award size={24} aria-hidden style={{ color: '#D99A21' }} />}
                right={look.dark ? <span className="text-xs font-medium" style={{ color: look.muted }}>{earned} of {badgeTotal} Earned</span> : undefined}
              >
                My Badges
              </CardTitle>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {look.art.badges.map((src, i) => (
                  <img
                    key={src}
                    src={src}
                    alt=""
                    className="w-full aspect-square object-cover rounded-2xl"
                    style={{ filter: i < earned ? undefined : 'saturate(.55) brightness(1.02)', opacity: i < earned ? 1 : 0.8 }}
                  />
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                {!look.dark ? <span className="text-base font-semibold" style={{ color: look.heading }}>{earned} of {badgeTotal} Earned</span> : null}
                <PillButton look={look} color={look.dark ? 'linear-gradient(180deg,#4CC3D6,#2A9FB8)' : 'linear-gradient(180deg,#9B6FDA,#7E4FC0)'} onClick={() => openPanel('badges')} expanded={panel === 'badges'} className={look.dark ? 'w-full' : ''}>
                  {look.dark ? 'View All Badges' : 'View My Badges'}
                  <ChevronRight size={18} aria-hidden />
                </PillButton>
              </div>
            </Card>

            <Card look={look} id="kids-bucks" className="p-5" style={{ background: look.dark ? look.card : 'linear-gradient(180deg,#FFF8EC,#FDEFD8)' }}>
              <CardTitle look={look} icon={<Coins size={24} aria-hidden style={{ color: '#D9A21F' }} />}>
                My PLCC Bucks
              </CardTitle>
              {look.bucksLayout === 'side' ? (
                <div className="mt-2 flex items-center gap-3">
                  <img src={look.art.chest} alt="" className="w-[56%] h-auto" style={ROUND} />
                  <div className="flex-1 flex flex-col gap-2 items-stretch">
                    <div className="rounded-2xl bg-white/90 px-3 py-2 text-center shadow-sm">
                      <span className="block text-3xl font-bold" style={{ color: look.heading }}>{balance}</span>
                      <span className="text-sm font-semibold" style={{ color: look.heading }}>Bucks</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-2 relative flex flex-col items-center">
                  <img src={look.art.chest} alt="" className="w-[80%] max-w-[220px] h-auto" style={ROUND} />
                  <span className="-mt-3 rounded-full px-8 py-0.5 text-2xl font-bold shadow" style={{ background: 'linear-gradient(180deg,#FCE58B,#F2C24B)', color: look.heading }}>
                    {balance}
                  </span>
                </div>
              )}
              <PillButton
                look={look}
                color={look.dark ? 'linear-gradient(180deg,#4CC3D6,#2A9FB8)' : 'linear-gradient(180deg,#9B6FDA,#7E4FC0)'}
                onClick={() => openPanel('bucks')}
                expanded={panel === 'bucks'}
                className="mt-3 w-full"
              >
                {look.ctaBucks}
                <ChevronRight size={18} aria-hidden />
              </PillButton>
            </Card>

            {look.points === 'quarter' ? <PointsHistory look={look} weeks={weeklyPoints} className="" compact /> : null}
          </div>

          {/* Points (Soft Garden) + Bible Challenge */}
          <div className="grid gap-4 lg:gap-5 lg:grid-cols-12">
            {look.points === 'wide' ? <PointsHistory look={look} weeks={weeklyPoints} className="lg:col-span-7" /> : null}
            <Card
              look={look}
              id="kids-challenge"
              className={`p-5 sm:p-6 pb-36 sm:pb-6 min-h-[200px] ${look.points === 'wide' ? 'lg:col-span-5' : 'lg:col-span-12'}`}
              style={{ background: look.dark ? 'linear-gradient(135deg,#F4F9FD 0%,#DCEBF8 60%,#E6F1DA 100%)' : 'linear-gradient(135deg,#FFF6F4 0%,#F8EAF6 100%)' }}
            >
              <img src={ART('g-bible')} alt="" aria-hidden className="absolute -bottom-2 -right-2 w-[60%] sm:w-[52%] max-w-[300px] h-auto" style={FADE_TOP_LEFT} />
              <div className="relative sm:max-w-[58%] space-y-3">
                <CardTitle look={look} icon={<Gamepad2 size={26} aria-hidden style={{ color: look.accent }} />}>
                  Bible Challenge
                </CardTitle>
                <p className="text-base sm:text-lg font-medium leading-snug" style={{ color: look.ink }}>
                  Reveal the Word, memory verses and fun questions!
                </p>
                <PillButton
                  look={look}
                  color={look.dark ? 'linear-gradient(180deg,#4CC3D6,#2A9FB8)' : 'linear-gradient(180deg,#9B6FDA,#7E4FC0)'}
                  onClick={() => openPanel('challenge')}
                  expanded={panel === 'challenge'}
                  className="text-base sm:text-lg px-6 whitespace-nowrap"
                >
                  Start Challenge
                  <ChevronRight size={20} aria-hidden />
                </PillButton>
              </div>
            </Card>
          </div>

          {/* Detail panel — opens from the card buttons and the sidebar */}
          {panel && panel !== 'theme' ? (
            <div ref={panelRef} className="scroll-mt-4 space-y-4 rounded-[28px] p-3 sm:p-4" style={{ background: look.dark ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.55)', boxShadow: CLAY }}>
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="text-lg font-semibold" style={{ color: look.dark ? '#FFFFFF' : look.heading }}>
                  {panel === 'checkin' ? 'My Check-in Code' : panel === 'badges' ? 'All My Badges' : panel === 'bucks' ? 'My PLCC Bucks' : 'Bible Challenge'}
                </h2>
                <button
                  type="button"
                  onClick={() => setPanel(null)}
                  aria-label="Close"
                  className="w-11 h-11 rounded-full flex items-center justify-center"
                  style={{ background: look.dark ? 'rgba(255,255,255,.18)' : '#FFFFFF', color: look.dark ? '#FFFFFF' : look.heading }}
                >
                  <X size={20} aria-hidden />
                </button>
              </div>

              {panel === 'checkin' ? (
                <Card look={look} className="p-5 sm:p-6 flex flex-wrap items-center gap-5" style={{ background: '#FFFFFF' }}>
                  {card ? (
                    <div className="bg-white p-3 rounded-2xl shrink-0 border-4" style={{ borderColor: look.track }}>
                      <QRCode value={card.qrPayload} size={160} aria-label={`${child.firstName}'s check-in code`} />
                    </div>
                  ) : (
                    <img src={look.art.calendar} alt="" className="w-[150px] h-auto" style={ROUND} />
                  )}
                  <div className="flex-1 min-w-[180px] space-y-2">
                    <p className="text-lg font-semibold" style={{ color: look.heading }}>
                      {card ? 'Show this at the Kids desk to check in and earn points.' : 'No check-in card yet. Ask the Kids desk to set one up.'}
                    </p>
                    {card?.cardNumber ? <p className="text-sm font-semibold tracking-wider" style={{ color: look.muted }}>Card #{card.cardNumber}</p> : null}
                    <p className="text-sm font-medium" style={{ color: look.muted }}>
                      Last check-in: {shortDate(stats.lastCheckinAt)} · {stats.weekStreak} {stats.weekStreak === 1 ? 'week' : 'weeks'} in a row
                    </p>
                  </div>
                </Card>
              ) : null}

              {panel === 'badges' ? (badges?.length ? <KidsBadgeGrid badges={badges} tone={tone} /> : <p className="px-2 text-sm font-semibold" style={{ color: look.dark ? '#fff' : look.muted }}>Badges are on their way.</p>) : null}

              {panel === 'bucks' ? (
                bucks ? (
                  <>
                    <BucksWalletCard wallet={bucks} tone={tone} />
                    <BucksPrizeShop childId={child.id} cardRef={child.id ? undefined : childId} tone={tone} />
                  </>
                ) : (
                  <p className="px-2 text-sm font-semibold" style={{ color: look.dark ? '#fff' : look.muted }}>PLCC Bucks are coming soon.</p>
                )
              ) : null}

              {panel === 'challenge' && child.id ? (
                <RevealTheWord childId={child.id} defaultOpen onReward={() => void fetchKidsView(childId).then(setData).catch(() => {})} />
              ) : null}
            </div>
          ) : null}
        </main>
      </div>
      {badges?.length ? <NewBadgeCelebration childId={child.id} badges={badges} tone={tone} /> : null}
    </div>
  );
}
