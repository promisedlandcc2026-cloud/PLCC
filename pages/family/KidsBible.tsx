import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Brain, Check, ChevronLeft, ChevronRight, Cloud, CloudOff, Loader2, Lock, Map as MapIcon, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { fetchBibleProgress, fetchKidsView, ParentDependentError, pushBibleProgress, type KidsTheme } from '../../lib/parentDependentsClient';
import { BTN, CLAY, FONT, useKidsFont, verseOfTheWeek } from '../../lib/kidsLook';
import { SUNBEAM_BIBLE_URL } from '../../lib/sunbeamBible';
import PromisedLandMap, { PL_COLORS, PromisedLandMiniMap } from '../../components/kids/PromisedLandMap';
import {
  BIBLE_BADGES,
  loadBibleProgress,
  MAP_PLACES,
  mergeEarned,
  progressFromEarned,
  withEarned,
  MEMORY_VERSES,
  SECTION_LABEL,
  QUIZZES,
  resetBibleProgress,
  saveBibleProgress,
  STORIES,
  TOTAL_ACTIVITIES,
  type BibleEarned,
  type BibleKind,
  type BibleProgress,
  type BibleSection,
  type BibleQuiz,
  type BibleStory,
  type MemoryVerse,
} from '../../lib/kidsBible';

/* My Bible — opened from Kids View. Stories, quizzes and memory verse games
   in the child's own Kids View look. */

type Look = {
  dark: boolean;
  page: string;
  bar: string;
  barInk: string;
  heading: string;
  ink: string;
  muted: string;
  card: string;
  accent: string;
  go: string;
  track: string;
  tiles: [string, string, string, string];
  scenery: string;
  avatar: string;
};

const LOOKS: Record<KidsTheme, Look> = {
  soft_garden: {
    dark: false,
    page: 'linear-gradient(160deg,#FBEAEA 0%,#F8EEF1 45%,#F3EDF6 100%)',
    bar: 'rgba(255,255,255,.85)',
    barInk: '#3B1F52',
    heading: '#4A1366',
    ink: '#2B1C3D',
    muted: '#6A5880',
    card: 'linear-gradient(180deg,#FFFBFA 0%,#FCF1F1 100%)',
    accent: 'linear-gradient(180deg,#9B6FDA,#7E4FC0)',
    go: 'linear-gradient(180deg,#5CC184,#3E8E5C)',
    track: '#EADCF8',
    tiles: [
      'linear-gradient(180deg,#FDEDE6,#F9E0D6)',
      'linear-gradient(180deg,#E6F2E8,#D5E9D9)',
      'linear-gradient(180deg,#F1E9FC,#E4D7F8)',
      'linear-gradient(180deg,#FEF3DC,#FBE6BF)',
    ],
    scenery: '/kids-view/g-scenery.webp',
    avatar: '/kids-view/g-avatar.webp',
  },
  adventure: {
    dark: true,
    page: 'linear-gradient(180deg,#1B4E86 0%,#1A5A93 45%,#0F4C7E 100%)',
    bar: 'rgba(255,255,255,.12)',
    barInk: '#FFFFFF',
    heading: '#14284A',
    ink: '#14284A',
    muted: '#4A5D75',
    card: 'linear-gradient(180deg,#F4F9FD 0%,#DCEBF8 100%)',
    accent: 'linear-gradient(180deg,#4CC3D6,#2A9FB8)',
    go: 'linear-gradient(180deg,#5CC184,#2FA36A)',
    track: '#CFE3F3',
    tiles: [
      'linear-gradient(180deg,#FFE9E5,#FCD8D0)',
      'linear-gradient(180deg,#D7F3EE,#BBE7DF)',
      'linear-gradient(180deg,#E6E3FD,#D3CFFA)',
      'linear-gradient(180deg,#FFF3DE,#FBE4BC)',
    ],
    scenery: '/kids-view/b-scenery.webp',
    avatar: '/kids-view/b-avatar.webp',
  },
};

type Screen =
  | { name: 'home' }
  | { name: 'stories' }
  | { name: 'story'; story: BibleStory; from?: 'journey' }
  | { name: 'quizzes' }
  | { name: 'quiz'; quiz: BibleQuiz; from?: 'journey' }
  | { name: 'verses' }
  | { name: 'verse'; verse: MemoryVerse; from?: 'journey' }
  | { name: 'journey' }
  | { name: 'map' }
  | { name: 'progress' };

const SECTIONS: BibleSection[] = ['promised', 'favorites'];

function SyncNote({ look, sync, name }: { look: Look; sync: 'checking' | 'account' | 'device'; name: string }) {
  if (sync === 'checking') return null;
  const color = look.dark ? 'rgba(255,255,255,.8)' : look.muted;
  return (
    <p role="status" className="flex items-center justify-center gap-1.5 text-sm font-medium text-center" style={{ color }}>
      {sync === 'account' ? <Cloud size={16} aria-hidden /> : <CloudOff size={16} aria-hidden />}
      {sync === 'account' ? `Saved to ${name}’s PLCC account` : 'Saved on this device for now. It will save to the PLCC account when you’re back online.'}
    </p>
  );
}
const JOURNEY = ['spies', 'jordan', 'jericho', 'caleb'];

type ListKind = 'Stories' | 'Quizzes' | 'Verses';

const JOURNEY_BLURB: Record<ListKind, string> = {
  Stories: 'Follow Joshua and Caleb from the wilderness all the way into the Promised Land.',
  Quizzes: 'Check your understanding as you follow Joshua and Caleb to the Promised Land.',
  Verses: 'Hide God’s promises for brave hearts in your heart, just like Joshua did.',
};

/** Group heading in the Stories, Quizzes and Memory Verses lists. The Promised Land
    group gets the Joshua and Caleb banner; Bible Favorites a small label. */
function SectionHeading({ look, section, kind }: { look: Look; section: BibleSection; kind: ListKind }) {
  if (section === 'promised') {
    return (
      <section className="relative overflow-hidden rounded-[26px] min-h-[170px] sm:min-h-[190px]" style={{ boxShadow: CLAY, border: '3px solid rgba(255,255,255,.95)', background: '#0F766E', color: '#FFFFFF' }}>
        <img
          src="/kids-bible/journey-hero-1200.webp"
          alt=""
          aria-hidden
          className="absolute inset-y-0 right-0 h-full w-[70%] sm:w-[52%] object-cover"
          style={{ objectPosition: '92% 30%' }}
        />
        <span
          aria-hidden
          className="absolute inset-0"
          style={{ background: 'linear-gradient(90deg, #17A398 0%, #12857A 30%, #0F766E 46%, rgba(15,118,110,.75) 58%, rgba(15,118,110,0) 74%)' }}
        />
        <div className="relative p-5 sm:p-7 max-w-[86%] sm:max-w-[72%]">
          <span className="inline-block rounded-full px-3.5 sm:px-4 py-1 text-xs sm:text-[15px] font-bold uppercase tracking-wide" style={{ background: 'linear-gradient(180deg,#FFD84D,#F5B323)', color: '#1F1A0A', boxShadow: BTN }}>
            {SECTION_LABEL[section]}
          </span>
          <h3 className="mt-3 text-[1.5rem] sm:text-[2.15rem] leading-tight font-bold" style={{ textShadow: '0 2px 8px rgba(0,0,0,.2)' }}>
            Journey to the Promised Land {kind === 'Verses' ? 'Memory Verses' : kind}
          </h3>
          <p className="mt-1.5 text-[15px] sm:text-lg leading-snug text-white/95">{JOURNEY_BLURB[kind]}</p>
        </div>
      </section>
    );
  }
  return (
    <h3 className="pt-3 flex items-center gap-2 text-[15px] sm:text-base font-bold uppercase tracking-wide" style={{ color: look.dark ? 'rgba(255,255,255,.85)' : '#6A5880' }}>
      <span aria-hidden>📖</span>
      {SECTION_LABEL[section]}
    </h3>
  );
}

/** Title for a list screen: 3D icon, name and a short line underneath. */
function ListHeader({ look, icon, title, subtitle }: { look: Look; icon: string; title: string; subtitle: string }) {
  const onDark = look.dark;
  return (
    <div>
      <h2 className="flex items-center gap-3 text-3xl sm:text-[2.4rem] font-bold leading-tight" style={{ color: onDark ? '#FFFFFF' : look.heading }}>
        <img src={icon} alt="" className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0" />
        {title}
      </h2>
      <p className="mt-1 text-base sm:text-lg sm:pl-[68px]" style={{ color: onDark ? 'rgba(255,255,255,.85)' : look.muted }}>
        {subtitle}
      </p>
    </div>
  );
}

const AUDIO_KEY = 'plcc:kids-bible:audio';

/* ------------------------------ Pieces ------------------------------ */

function Card({ look, className = '', style, children }: { look: Look; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <section
      className={`relative overflow-hidden rounded-[26px] ${className}`}
      style={{ background: look.card, boxShadow: CLAY, border: '2px solid rgba(255,255,255,.9)', color: look.ink, ...style }}
    >
      {children}
    </section>
  );
}

function Btn({
  look,
  kind = 'accent',
  onClick,
  disabled,
  children,
  className = '',
  type = 'button',
}: {
  look: Look;
  kind?: 'accent' | 'go' | 'soft';
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
  type?: 'button' | 'submit';
}) {
  const soft = kind === 'soft';
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-full px-5 text-[16px] font-semibold transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
      style={
        soft
          ? { background: '#FFFFFF', color: look.heading, boxShadow: CLAY }
          : { background: kind === 'go' ? look.go : look.accent, color: '#FFFFFF', boxShadow: BTN }
      }
    >
      {children}
    </button>
  );
}

function ListRow({ look, emoji, title, sub, done, onClick }: { look: Look; emoji: string; title: string; sub: string; done: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="w-full min-h-[80px] flex items-center gap-3 sm:gap-4 rounded-[22px] pl-3 sm:pl-4 pr-4 sm:pr-5 py-3 text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ background: look.card, boxShadow: CLAY, border: '2px solid rgba(255,255,255,.95)', color: look.ink }}
      >
        <span className="w-[54px] h-[54px] sm:w-[60px] sm:h-[60px] rounded-full bg-white flex items-center justify-center text-[28px] sm:text-[32px] shrink-0" style={{ boxShadow: '0 3px 10px rgba(60,30,90,.10)' }} aria-hidden>
          {emoji}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-lg sm:text-xl font-bold leading-tight" style={{ color: look.heading }}>
            {title}
          </span>
          <span className="block text-[15px] font-medium truncate mt-0.5" style={{ color: look.muted }}>
            {sub}
          </span>
        </span>
        {done ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[15px] font-bold" style={{ background: '#FDEFC2', color: '#5A3E00' }}>
            <span aria-hidden>⭐</span> Done
          </span>
        ) : (
          <ChevronRight size={26} strokeWidth={2.5} aria-hidden style={{ color: look.heading }} className="shrink-0" />
        )}
      </button>
    </li>
  );
}

function ScreenTitle({ look, children }: { look: Look; children: React.ReactNode }) {
  return (
    <h2 className="text-2xl sm:text-3xl font-bold" style={{ color: look.dark ? '#FFFFFF' : look.heading }}>
      {children}
    </h2>
  );
}

/* --------------------------- Memory game ---------------------------- */

type Token = { text: string; blank?: { word: string; trail: string } };

function tokenize(verse: MemoryVerse): Token[] {
  const pending = verse.wordsToHide.map((w) => w.toLowerCase());
  return verse.text.split(/(\s+)/).map((t) => {
    const m = t.match(/^([\w’']+)([^\w’']*)$/);
    if (m) {
      const at = pending.indexOf(m[1].toLowerCase());
      if (at !== -1) {
        pending.splice(at, 1); // hide each listed word once
        return { text: t, blank: { word: m[1], trail: m[2] } };
      }
    }
    return { text: t };
  });
}

function MemoryGame({ look, verse, onPerfect, speak }: { look: Look; verse: MemoryVerse; onPerfect: () => void; speak: (t: string) => void }) {
  const tokens = useMemo(() => tokenize(verse), [verse]);
  const blanks = tokens.filter((t) => t.blank).map((t) => t.blank!.word);
  const bank = useMemo(() => [...verse.wordsToHide].map((w, i) => ({ w, i })).sort(() => Math.random() - 0.5), [verse]);
  const [mode, setMode] = useState<'study' | 'play'>('study');
  const [filled, setFilled] = useState<Array<number | null>>(() => blanks.map(() => null)); // bank index per blank
  const [active, setActive] = useState(0);
  const [checked, setChecked] = useState<null | number>(null);

  const used = new Set(filled.filter((v): v is number => v != null));
  const restart = () => {
    setFilled(blanks.map(() => null));
    setActive(0);
    setChecked(null);
  };

  const place = (bankIdx: number) => {
    if (used.has(bankIdx)) return;
    const next = [...filled];
    const target = next[active] == null ? active : next.findIndex((v) => v == null);
    if (target === -1) return;
    next[target] = bankIdx;
    setFilled(next);
    setChecked(null);
    const nextEmpty = next.findIndex((v) => v == null);
    if (nextEmpty !== -1) setActive(nextEmpty);
  };

  const clearBlank = (i: number) => {
    const next = [...filled];
    next[i] = null;
    setFilled(next);
    setActive(i);
    setChecked(null);
  };

  const check = () => {
    const right = filled.filter((b, i) => b != null && bank.find((x) => x.i === b)?.w.toLowerCase() === blanks[i].toLowerCase()).length;
    setChecked(right);
    if (right === blanks.length) onPerfect();
  };

  if (mode === 'study') {
    return (
      <Card look={look} className="p-6 sm:p-8 space-y-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-wider" style={{ color: look.muted }}>
          Read it, then play
        </p>
        <blockquote className="text-2xl sm:text-3xl font-semibold leading-snug" style={{ color: look.heading }}>
          “{verse.text}”
        </blockquote>
        <p className="font-semibold" style={{ color: look.muted }}>
          {verse.ref} · KJV
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Btn look={look} kind="soft" onClick={() => speak(`${verse.text} ${verse.ref}`)}>
            <Volume2 size={20} aria-hidden /> Hear it
          </Btn>
          <Btn look={look} onClick={() => setMode('play')}>
            I’m ready, let’s play!
          </Btn>
        </div>
      </Card>
    );
  }

  let bi = -1;
  return (
    <Card look={look} className="p-6 sm:p-8 space-y-6">
      <p className="text-center font-semibold" style={{ color: look.muted }}>
        Tap a word to fill the glowing blank. Tap a filled blank to take the word back.
      </p>
      <p className="text-xl sm:text-2xl leading-[2.4] text-center" style={{ color: look.heading }}>
        {tokens.map((t, k) => {
          if (!t.blank) return <React.Fragment key={k}>{t.text}</React.Fragment>;
          bi += 1;
          const i = bi;
          const val = filled[i] != null ? bank.find((x) => x.i === filled[i])!.w : null;
          const right = checked != null && val != null && val.toLowerCase() === t.blank.word.toLowerCase();
          const wrong = checked != null && !right;
          return (
            <React.Fragment key={k}>
              <button
                type="button"
                onClick={() => (val ? clearBlank(i) : setActive(i))}
                aria-label={val ? `Blank ${i + 1}: ${val}. Tap to remove` : `Blank ${i + 1}, empty`}
                className="inline-flex min-w-[88px] justify-center rounded-xl px-2.5 mx-0.5 align-middle leading-[1.6] font-semibold border-2"
                style={{
                  background: right ? '#D1FAE5' : wrong ? '#FEE2E2' : val ? '#FFFFFF' : 'rgba(255,255,255,.55)',
                  borderColor: i === active && !val ? '#F472B6' : right ? '#34D399' : wrong ? '#F87171' : 'transparent',
                  borderStyle: val ? 'solid' : 'dashed',
                  boxShadow: i === active && !val ? '0 0 0 4px rgba(244,114,182,.25)' : undefined,
                }}
              >
                {val || '\u00A0'}
              </button>
              {t.blank.trail}
            </React.Fragment>
          );
        })}
      </p>
      <div className="flex flex-wrap justify-center gap-2.5" aria-label="Word bank">
        {bank.map((b) => (
          <button
            key={b.i}
            type="button"
            disabled={used.has(b.i)}
            onClick={() => place(b.i)}
            className="min-h-[46px] rounded-full px-5 text-lg font-semibold bg-white disabled:opacity-30 transition-transform enabled:hover:-translate-y-0.5"
            style={{ color: look.heading, boxShadow: BTN }}
          >
            {b.w}
          </button>
        ))}
      </div>
      {checked != null ? (
        <p
          role="status"
          className={`text-center text-lg font-semibold rounded-2xl px-4 py-3 ${checked === blanks.length ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}
        >
          {checked === blanks.length ? 'Perfect! You hid it in your heart! 🎉💖' : `You got ${checked} of ${blanks.length}. Try again!`}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-center gap-3">
        <Btn look={look} kind="soft" onClick={restart}>
          <RotateCcw size={18} aria-hidden /> Start over
        </Btn>
        <Btn look={look} kind="go" onClick={check} disabled={filled.some((v) => v == null)}>
          Check my answers
        </Btn>
      </div>
    </Card>
  );
}

/* ------------------------------- Page ------------------------------- */

export default function KidsBiblePage() {
  useKidsFont();
  const { childId = '' } = useParams<{ childId: string }>();
  const [name, setName] = useState('');
  const [theme, setTheme] = useState<KidsTheme>('soft_garden');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<BibleProgress>(() => loadBibleProgress(childId));
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [page, setPage] = useState(0);
  const [qIndex, setQIndex] = useState(0);
  const [qScore, setQScore] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  // 'account' = saved to the child's PLCC account; 'device' = only on this device for now
  const [sync, setSync] = useState<'checking' | 'account' | 'device'>('checking');
  const [audioOn, setAudioOn] = useState(() => {
    try {
      return localStorage.getItem(AUDIO_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const look = LOOKS[theme];
  const verse = useMemo(verseOfTheWeek, []);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    let live = true;
    setLoading(true);
    fetchKidsView(childId)
      .then((d) => {
        if (!live) return;
        setName(d.child.firstName.replace(/\([^)]*\)?|\)/g, ' ').trim().split(/\s+/)[0] || 'Friend');
        setTheme(d.child.theme || 'soft_garden');
      })
      .catch((err) => live && setError(err instanceof ParentDependentError ? err.message : 'Could not open My Bible.'))
      .finally(() => live && setLoading(false));

    // Start from this device's copy, then bring in the PLCC account copy.
    const local = loadBibleProgress(childId);
    setProgress(local);
    setSync('checking');
    fetchBibleProgress(childId)
      .then(async (remote) => {
        if (!live) return;
        const merged = mergeEarned(local.earned, remote);
        const p = progressFromEarned(merged);
        setProgress((cur) => progressFromEarned(mergeEarned(cur.earned, p.earned)));
        saveBibleProgress(childId, p);
        // This device had stars the account didn't (earned offline) — send them up.
        if (Object.keys(merged).some((k) => (remote[k] ?? -1) < merged[k])) await pushBibleProgress(childId, merged);
        if (live) setSync('account');
      })
      .catch(() => live && setSync('device'));
    return () => {
      live = false;
    };
  }, [childId]);

  /** Save to the PLCC account; if that fails the stars stay on this device and go up later. */
  const syncUp = useCallback(
    (earned: BibleEarned) => {
      pushBibleProgress(childId, earned)
        .then((server) => {
          setProgress((cur) => {
            const p = progressFromEarned(mergeEarned(cur.earned, server));
            saveBibleProgress(childId, p);
            return p;
          });
          setSync('account');
        })
        .catch(() => setSync('device'));
    },
    [childId]
  );

  // Back online after a dead battery or lost signal: send anything earned meanwhile.
  useEffect(() => {
    const onOnline = () => syncUp(loadBibleProgress(childId).earned);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [childId, syncUp]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const speak = useCallback(
    (text: string) => {
      if (!audioOn || !canSpeak) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.9;
      u.pitch = 1.05;
      window.speechSynthesis.speak(u);
    },
    [audioOn, canSpeak]
  );

  const toggleAudio = () => {
    const next = !audioOn;
    setAudioOn(next);
    if (!next) window.speechSynthesis?.cancel();
    try {
      localStorage.setItem(AUDIO_KEY, next ? 'on' : 'off');
    } catch {
      /* optional */
    }
  };

  const go = (s: Screen) => {
    window.speechSynthesis?.cancel();
    setScreen(s);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /** Record stars for an activity. Redoing it only counts if the new result is better. */
  const award = (kind: BibleKind, id: string, stars: number, msg: string) => {
    const before = progress.earned[`${kind}:${id}`] ?? -1;
    if (stars <= before) {
      setToast(msg);
      return;
    }
    const next = withEarned(progress, kind, id, stars);
    saveBibleProgress(childId, next);
    setProgress(next);
    syncUp(next.earned);
    setToast(`${msg}  +${stars - Math.max(before, 0)} ⭐`);
    return next;
  };

  const visitPlace = (id: string) => {
    setPlace(id);
    if (window.innerWidth < 768) {
      window.setTimeout(() => document.getElementById('place-info')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
    }
    if (progress.placesVisited.includes(id)) return;
    const all = progress.placesVisited.length + 1 === MAP_PLACES.length;
    award('place', id, 1, all ? 'You explored the whole land! 🗺️' : 'New place explored!');
  };

  const openStory = (story: BibleStory, from?: 'journey') => {
    setPage(0);
    go({ name: 'story', story, from });
  };
  const openQuiz = (quiz: BibleQuiz, from?: 'journey') => {
    setQIndex(0);
    setQScore(0);
    setPicked(null);
    go({ name: 'quiz', quiz, from });
  };

  const done = progress.storiesCompleted.length + progress.quizzesCompleted.length + progress.versesMemorized.length;
  const pct = Math.round((done / TOTAL_ACTIVITIES) * 100);
  const onDark = look.dark ? '#FFFFFF' : look.heading;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2" style={{ background: look.page, color: onDark, fontFamily: FONT }}>
        <Loader2 className="animate-spin" size={20} aria-hidden /> Opening My Bible…
      </div>
    );
  }
  if (error) {
    return (
      <div className="min-h-screen p-6 flex flex-col items-center justify-center gap-4" style={{ background: look.page, fontFamily: FONT }}>
        <p className="text-sm font-semibold text-rose-800 bg-white/80 rounded-xl px-4 py-2">{error}</p>
        <Link to="/family" className="text-sm font-bold underline bg-white/80 rounded-xl px-4 py-2">
          Back to My Family
        </Link>
      </div>
    );
  }

  const journeyDone = JOURNEY.filter((id) => progress.storiesCompleted.includes(id)).length + JOURNEY.filter((id) => progress.quizzesCompleted.includes(`${id}-quiz`)).length;
  const backTo = (fallback: Screen, from?: 'journey') => () => go(from === 'journey' ? { name: 'journey' } : fallback);
  const back =
    screen.name === 'home'
      ? null
      : screen.name === 'story'
        ? backTo({ name: 'stories' }, screen.from)
        : screen.name === 'quiz'
          ? backTo({ name: 'quizzes' }, screen.from)
          : screen.name === 'verse'
            ? backTo({ name: 'verses' }, screen.from)
            : screen.name === 'map'
              ? () => go({ name: 'journey' })
              : () => go({ name: 'home' });

  /* Greeting shown on the home and Journey screens. */
  const helloBanner = (
    <section
      className="relative overflow-hidden rounded-[26px] min-h-[132px] sm:min-h-[176px]"
      style={{ boxShadow: CLAY, border: '2px solid rgba(255,255,255,.95)', background: look.card }}
    >
      {theme === 'soft_garden' ? (
        <img src="/kids-bible/hello-garden.webp" alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: '0% 50%' }} />
      ) : (
        <>
          <img
            src={look.scenery}
            alt=""
            aria-hidden
            className="hidden sm:block absolute inset-y-0 right-0 h-full w-[58%] object-cover"
            style={{ maskImage: 'linear-gradient(90deg,transparent,#000 40%)', WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 40%)' }}
          />
          <img
            src={look.avatar}
            alt=""
            aria-hidden
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-[92px] h-[92px] sm:w-[136px] sm:h-[136px] rounded-full object-cover border-4 border-white shadow-lg"
          />
        </>
      )}
      <div className={`relative h-full min-h-[inherit] flex flex-col justify-center ${theme === 'soft_garden' ? 'pl-[150px]' : 'pl-[118px]'} sm:pl-[25%] pr-4 py-4 sm:max-w-[78%]`}>
        <h2 className="text-[1.6rem] sm:text-[2.6rem] leading-tight font-bold" style={{ color: look.heading, textShadow: '0 1px 10px rgba(255,255,255,.7)' }}>
          Hello, {name}! <span aria-hidden>👋</span>
        </h2>
        <p className="mt-0.5 text-[15px] sm:text-xl font-medium" style={{ color: look.heading, textShadow: '0 1px 8px rgba(255,255,255,.8)' }}>
          Choose an adventure and grow in God’s Word.
        </p>
      </div>
    </section>
  );

  return (
    <div className="min-h-screen p-2.5 sm:p-5" style={{ background: look.page, color: look.ink, fontFamily: FONT }}>
      <div className="max-w-[1100px] mx-auto space-y-4 sm:space-y-5">
        {/* Top bar */}
        <header className="kids-bible-bar flex items-center gap-2 rounded-full p-1.5" style={{ background: look.bar, boxShadow: CLAY, color: look.barInk }}>
          {back ? (
            <button type="button" onClick={back} className="min-h-[44px] inline-flex items-center gap-1 rounded-full px-3 font-semibold hover:bg-black/5">
              <ChevronLeft size={20} aria-hidden /> Back
            </button>
          ) : (
            <Link to={`/family/kids/${childId}`} className="min-h-[44px] inline-flex items-center gap-1 rounded-full px-3 font-semibold hover:bg-black/5">
              <ChevronLeft size={20} aria-hidden />
              <span className="sr-only sm:not-sr-only">Kids View</span>
            </Link>
          )}
          <h1 className="flex-1 text-center text-lg sm:text-xl font-bold truncate">📖 {name}’s Bible</h1>
          <span
            className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-3 py-1.5 font-semibold whitespace-nowrap"
            title="Bible stars come from stories, quizzes, verses and the map. Church points come from check-ins."
          >
            ⭐ {progress.stars} Bible {progress.stars === 1 ? 'star' : 'stars'}
          </span>
          {canSpeak ? (
            <button
              type="button"
              onClick={toggleAudio}
              aria-pressed={audioOn}
              aria-label={audioOn ? 'Read aloud is on' : 'Read aloud is off'}
              className="w-11 h-11 rounded-full inline-flex items-center justify-center hover:bg-black/5"
            >
              {audioOn ? <Volume2 size={20} aria-hidden /> : <VolumeX size={20} aria-hidden />}
            </button>
          ) : null}
        </header>

        {/* Overall progress */}
        <div className="h-3 rounded-full overflow-hidden" style={{ background: look.dark ? 'rgba(255,255,255,.2)' : look.track }} aria-label={`${pct}% of My Bible done`} role="img">
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: look.accent }} />
        </div>

        {/* -------------------------------- Home -------------------------------- */}
        {screen.name === 'home' ? (
          <>
            {helloBanner}

            {/* Journey to the Promised Land */}
            <button
              type="button"
              onClick={() => go({ name: 'journey' })}
              className="relative w-full overflow-hidden rounded-[26px] text-left transition-transform hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ background: 'linear-gradient(135deg, #0B766E 0%, #015F5A 55%, #01504E 100%)', boxShadow: CLAY, color: '#FFFFFF' }}
            >
              <img
                src="/kids-bible/map.webp"
                alt=""
                aria-hidden
                className="absolute right-1 sm:right-4 top-1/2 -translate-y-1/2 w-[120px] sm:w-[290px] h-auto pointer-events-none"
              />
              <span className="relative block p-5 sm:p-7 pr-[124px] sm:pr-[310px]">
                <span className="inline-block rounded-full px-3.5 py-1 text-xs sm:text-sm font-bold uppercase tracking-wide" style={{ background: 'linear-gradient(180deg,#FCD96A,#F2B630)', color: '#5A3300' }}>
                  Adventure
                </span>
                <span className="block mt-2.5 text-2xl sm:text-[2.1rem] font-bold leading-tight">Journey to the Promised Land</span>
                <span className="block mt-1.5 text-[15px] sm:text-lg text-white/90 leading-snug">Spy out Canaan, cross the Jordan, bring down Jericho’s walls and climb Caleb’s mountain.</span>
                <span className="mt-4 flex items-center gap-3 sm:gap-5">
                  <span className="flex-1 max-w-[400px] h-3 rounded-full bg-white/20 overflow-hidden">
                    <span className="block h-full rounded-full transition-[width]" style={{ width: `${(journeyDone / 8) * 100}%`, background: 'linear-gradient(90deg,#FCD96A,#F2B630)' }} />
                  </span>
                  <span className="text-[15px] sm:text-lg font-bold whitespace-nowrap">{journeyDone === 8 ? 'Complete! 🎉' : `${journeyDone} of 8 steps`}</span>
                </span>
              </span>
            </button>

            {/* Four activity tiles */}
            <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
              {(
                [
                  { s: { name: 'stories' } as Screen, icon: 'books', title: 'Stories', desc: 'Bible tales, page by page', count: `${progress.storiesCompleted.length}/${STORIES.length}` },
                  { s: { name: 'quizzes' } as Screen, icon: 'brain', title: 'Quizzes', desc: 'Test what you know', count: `${progress.quizzesCompleted.length}/${QUIZZES.length}` },
                  { s: { name: 'verses' } as Screen, icon: 'sparkles', title: 'Memory Verses', desc: 'Hide it in your heart', count: `${progress.versesMemorized.length}/${MEMORY_VERSES.length}` },
                  { s: { name: 'progress' } as Screen, icon: 'trophy', title: 'My Progress', desc: 'Stars & badges', count: `⭐ ${progress.stars}` },
                ]
              ).map((m, i) => (
                <button
                  key={m.title}
                  type="button"
                  onClick={() => go(m.s)}
                  className="rounded-[22px] pl-3 pr-4 py-3 sm:py-3.5 text-left flex items-center gap-3 sm:gap-4 min-h-[88px] transition-transform hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ background: look.tiles[i], boxShadow: CLAY, border: '2px solid rgba(255,255,255,.9)', color: look.heading }}
                >
                  <img src={`/kids-bible/${m.icon}.webp`} alt="" className="w-16 h-16 sm:w-[72px] sm:h-[72px] object-contain shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xl sm:text-2xl font-bold leading-tight">{m.title}</span>
                    <span className="block text-[15px] sm:text-base mt-0.5" style={{ color: look.dark ? look.muted : look.heading, opacity: look.dark ? 1 : 0.85 }}>
                      {m.desc}
                    </span>
                  </span>
                  <span className="self-start rounded-full bg-white/90 px-3 py-1 text-[15px] font-bold shadow-sm whitespace-nowrap">{m.count}</span>
                </button>
              ))}

              {/* Sunbeam Bible picture storybook — its own website, opens in a new tab */}
              <a
                href={SUNBEAM_BIBLE_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Picture Storybook: turn the pages of Sunbeam Bible (opens in a new tab)"
                className="sm:col-span-2 rounded-[22px] pl-3 pr-4 py-3 sm:py-3.5 text-left flex items-center gap-3 sm:gap-4 min-h-[88px] transition-transform hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  background: look.dark ? 'linear-gradient(135deg,#FFF3C9 0%,#FCE3A1 100%)' : 'linear-gradient(135deg,#FFF6D8 0%,#FDE7B0 100%)',
                  boxShadow: CLAY,
                  border: '2px solid rgba(255,255,255,.9)',
                  color: look.dark ? '#14284A' : look.heading,
                }}
              >
                <img
                  src="/kids-bible/storybook.webp"
                  alt=""
                  className="w-24 h-16 sm:w-28 sm:h-[72px] object-cover rounded-2xl shrink-0 border-2 border-white shadow-sm"
                />
                <span className="flex-1 min-w-0">
                  <span className="block text-xl sm:text-2xl font-bold leading-tight">Picture Storybook</span>
                  <span className="block text-[15px] sm:text-base mt-0.5" style={{ opacity: 0.85 }}>
                    Turn the pages of a real storybook — Noah, David, Jonah and more
                  </span>
                </span>
                <span className="self-start inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[15px] font-bold shadow-sm whitespace-nowrap">
                  Open <ArrowRight size={16} aria-hidden />
                </span>
              </a>
            </div>

            {/* Verse of the Week */}
            <Card look={look} className="px-5 pt-5 pb-6 sm:pt-4 sm:pb-6 text-center" style={look.dark ? undefined : { background: 'linear-gradient(180deg,#FEF6F7 0%,#FEF1F1 60%,#FDEAE4 100%)' }}>
              {theme === 'soft_garden' ? (
                <>
                  <img src="/kids-bible/verse-left.webp" alt="" aria-hidden className="hidden sm:block absolute left-0 bottom-0 w-[190px] h-auto pointer-events-none" />
                  <img src="/kids-bible/verse-right.webp" alt="" aria-hidden className="hidden sm:block absolute right-0 bottom-0 w-[84px] h-auto pointer-events-none" />
                </>
              ) : null}
              <div className="relative space-y-2.5 sm:px-[9%]">
                <h3
                  className="inline-block rounded-full px-5 py-1 text-sm sm:text-base font-bold uppercase tracking-wide text-white"
                  style={{ background: look.dark ? 'linear-gradient(180deg,#4CC3D6,#2A9FB8)' : 'linear-gradient(180deg,#B565D8,#8E3DB8)', boxShadow: BTN }}
                >
                  Verse of the Week
                </h3>
                <p className="text-xl sm:text-[1.6rem] font-bold italic leading-snug text-balance" style={{ color: look.dark ? look.heading : '#560866' }}>
                  “{verse.text}”
                </p>
                <p className="text-base sm:text-lg font-medium" style={{ color: look.dark ? look.muted : '#4A1366' }}>
                  {verse.ref} · KJV
                </p>
                {canSpeak && audioOn ? (
                  <Btn look={look} kind="soft" onClick={() => speak(`${verse.text} ${verse.ref}`)}>
                    <Volume2 size={20} aria-hidden /> Listen
                  </Btn>
                ) : null}
              </div>
            </Card>
            <SyncNote look={look} sync={sync} name={name} />
          </>
        ) : null}

        {/* ------------------------------- Stories ------------------------------ */}
        {screen.name === 'stories' ? (
          <>
            <ListHeader look={look} icon="/kids-bible/books.webp" title="Bible Stories" subtitle="Read God’s Word one page at a time, and listen along." />
            {SECTIONS.map((sec) => (
              <div key={sec} className="space-y-3">
                <SectionHeading look={look} section={sec} kind="Stories" />
                <ul className="space-y-3">
                  {STORIES.filter((s) => s.section === sec).map((s) => (
                    <ListRow
                      key={s.id}
                      look={look}
                      emoji={s.emoji}
                      title={s.title}
                      sub={`Ages ${s.age} · ${s.pages.length} pages`}
                      done={progress.storiesCompleted.includes(s.id)}
                      onClick={() => openStory(s)}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </>
        ) : null}

        {screen.name === 'story' ? (
          <Card look={look} className="p-6 sm:p-8 text-center space-y-5">
            <p className="text-sm font-semibold" style={{ color: look.muted }}>
              {screen.story.title} · Page {page + 1} of {screen.story.pages.length}
            </p>
            <div className="text-7xl sm:text-8xl leading-none py-2" aria-hidden>
              {screen.story.pages[page].illustration}
            </div>
            <p className="text-xl sm:text-2xl leading-relaxed font-medium min-h-[6rem]" style={{ color: look.heading }} aria-live="polite">
              {screen.story.pages[page].text}
            </p>
            <div className="flex items-center justify-center gap-1.5" aria-hidden>
              {screen.story.pages.map((_, i) => (
                <span key={i} className="h-2.5 rounded-full transition-all" style={{ width: i === page ? 24 : 10, background: i <= page ? look.accent : look.track }} />
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Btn look={look} kind="soft" onClick={() => setPage((p) => p - 1)} disabled={page === 0}>
                <ChevronLeft size={20} aria-hidden /> Back
              </Btn>
              {canSpeak && audioOn ? (
                <Btn look={look} kind="soft" onClick={() => speak(screen.story.pages[page].text)}>
                  <Volume2 size={20} aria-hidden /> Read to me
                </Btn>
              ) : null}
              {page < screen.story.pages.length - 1 ? (
                <Btn look={look} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight size={20} aria-hidden />
                </Btn>
              ) : (
                <Btn
                  look={look}
                  kind="go"
                  onClick={() => {
                    award('story', screen.story.id, 3, 'Great job reading the story! 🌟');
                    go(screen.from === 'journey' ? { name: 'journey' } : { name: 'stories' });
                  }}
                >
                  Finish 🎉
                </Btn>
              )}
            </div>
          </Card>
        ) : null}

        {/* ------------------------------- Quizzes ------------------------------ */}
        {screen.name === 'quizzes' ? (
          <>
            <ListHeader look={look} icon="/kids-bible/brain.webp" title="Fun Quizzes" subtitle="Test what you know from each Bible adventure!" />
            {SECTIONS.map((sec) => (
              <div key={sec} className="space-y-3">
                <SectionHeading look={look} section={sec} kind="Quizzes" />
                <ul className="space-y-3">
                  {QUIZZES.filter((q) => q.section === sec).map((q) => (
                    <ListRow
                      key={q.id}
                      look={look}
                      emoji={q.emoji}
                      title={q.title}
                      sub={`${q.questions.length} questions`}
                      done={progress.quizzesCompleted.includes(q.id)}
                      onClick={() => openQuiz(q)}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </>
        ) : null}

        {screen.name === 'quiz' ? (
          (() => {
            const q = screen.quiz.questions[qIndex];
            const last = qIndex === screen.quiz.questions.length - 1;
            return (
              <Card look={look} className="p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-3">
                  <span className="font-semibold shrink-0" style={{ color: look.muted }}>
                    {qIndex + 1} / {screen.quiz.questions.length}
                  </span>
                  <span className="flex-1 h-3 rounded-full overflow-hidden" style={{ background: look.track }}>
                    <span className="block h-full rounded-full transition-[width]" style={{ width: `${((qIndex + (picked != null ? 1 : 0)) / screen.quiz.questions.length) * 100}%`, background: look.accent }} />
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold leading-snug" style={{ color: look.heading }}>
                  {q.q}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {q.options.map((opt, i) => {
                    const isRight = picked != null && i === q.answer;
                    const isWrong = picked === i && i !== q.answer;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={picked != null}
                        onClick={() => {
                          setPicked(i);
                          if (i === q.answer) setQScore((s) => s + 1);
                        }}
                        className="min-h-[60px] rounded-2xl px-4 text-left text-lg font-semibold border-2 transition-transform enabled:hover:-translate-y-0.5"
                        style={{
                          background: isRight ? '#D1FAE5' : isWrong ? '#FEE2E2' : '#FFFFFF',
                          borderColor: isRight ? '#34D399' : isWrong ? '#F87171' : 'transparent',
                          color: look.heading,
                          boxShadow: BTN,
                        }}
                      >
                        {opt} {isRight ? '✅' : isWrong ? '❌' : ''}
                      </button>
                    );
                  })}
                </div>
                {picked != null ? (
                  <div className="space-y-4">
                    <p role="status" className={`rounded-2xl px-4 py-3 text-lg font-semibold ${picked === q.answer ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
                      {picked === q.answer ? 'Yes! That’s right! 🎉' : `Good try! The answer is: ${q.options[q.answer]}`}
                    </p>
                    <Btn
                      look={look}
                      className="w-full"
                      kind={last ? 'go' : 'accent'}
                      onClick={() => {
                        if (!last) {
                          setQIndex((n) => n + 1);
                          setPicked(null);
                          return;
                        }
                        award('quiz', screen.quiz.id, qScore + 2, `Quiz done! You got ${qScore}/${screen.quiz.questions.length} 🌟`);
                        go(screen.from === 'journey' ? { name: 'journey' } : { name: 'quizzes' });
                      }}
                    >
                      {last ? 'Finish quiz 🎉' : 'Next question'}
                    </Btn>
                  </div>
                ) : null}
              </Card>
            );
          })()
        ) : null}

        {/* ---------------------------- Memory verses --------------------------- */}
        {screen.name === 'verses' ? (
          <>
            <ListHeader look={look} icon="/kids-bible/sparkles.webp" title="Memory Verses" subtitle="Hide God’s Word in your heart, one verse at a time." />
            {SECTIONS.map((sec) => (
              <div key={sec} className="space-y-3">
                <SectionHeading look={look} section={sec} kind="Verses" />
                <ul className="space-y-3">
                  {MEMORY_VERSES.filter((v) => v.section === sec).map((v) => (
                    <ListRow key={v.id} look={look} emoji={v.section === 'promised' ? '📜' : '✨'} title={v.ref} sub={v.text} done={progress.versesMemorized.includes(v.id)} onClick={() => go({ name: 'verse', verse: v })} />
                  ))}
                </ul>
              </div>
            ))}
          </>
        ) : null}

        {screen.name === 'verse' ? (
          <>
            <ScreenTitle look={look}>💖 {screen.verse.ref}</ScreenTitle>
            <MemoryGame key={screen.verse.id} look={look} verse={screen.verse} speak={speak} onPerfect={() => award('verse', screen.verse.id, 5, 'You memorized it! 💖')} />
          </>
        ) : null}

        {/* ------------------------- Promised Land journey ------------------------ */}
        {screen.name === 'journey' ? (
          <>
            {helloBanner}

            <section
              className="relative overflow-hidden rounded-[26px] min-h-[300px] sm:min-h-[260px] lg:min-h-0 lg:aspect-[2132/582]"
              style={{ boxShadow: CLAY, background: '#0E5C86', color: '#FFFFFF' }}
            >
              <img
                src="/kids-bible/journey-hero.webp"
                srcSet="/kids-bible/journey-hero-1200.webp 1200w, /kids-bible/journey-hero.webp 2132w"
                sizes="(min-width: 1024px) 1100px, 100vw"
                alt=""
                aria-hidden
                className="absolute inset-0 w-full h-full object-cover"
                style={{ objectPosition: '82% 50%' }}
              />
              <span
                aria-hidden
                className="absolute inset-0 lg:hidden"
                style={{ background: 'linear-gradient(90deg, rgba(10,72,112,.92) 0%, rgba(10,72,112,.7) 55%, rgba(10,72,112,0) 85%)' }}
              />
              <div className="relative h-full flex flex-col justify-center p-5 sm:p-7 lg:pl-[4%] max-w-[82%] sm:max-w-[66%] lg:max-w-[62%]">
                <span className="relative inline-flex items-center self-start h-10 sm:h-12 pl-[52px] sm:pl-[64px] pr-5 ml-1.5 rounded-full font-bold uppercase tracking-wide text-[15px] sm:text-lg" style={{ background: 'linear-gradient(180deg,#FFD84D,#F5B323)', color: '#3A1A5A', boxShadow: BTN }}>
                  <img src="/kids-bible/compass.webp" alt="" aria-hidden className="absolute -left-2 top-1/2 -translate-y-1/2 w-[54px] h-[54px] sm:w-[66px] sm:h-[66px]" />
                  Adventure
                </span>
                <h2 className="mt-3 text-[1.9rem] sm:text-[2.4rem] xl:text-[2.75rem] leading-[1.05] font-bold" style={{ textShadow: '0 3px 10px rgba(0,0,0,.25)' }}>
                  Journey to the Promised Land
                </h2>
                <p className="mt-2.5 text-[15px] sm:text-lg leading-snug text-white/95 max-w-[540px]" style={{ textShadow: '0 1px 6px rgba(0,0,0,.25)' }}>
                  God promised His people a land “flowing with milk and honey.” Follow Joshua and Caleb, one step at a time. Read each story, then take its quiz.
                </p>
                <div className="mt-4 flex items-center gap-3 sm:gap-4">
                  <span className="flex-1 max-w-[340px] h-3.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,.28)' }}>
                    <span className="block h-full rounded-full transition-[width]" style={{ width: `${(journeyDone / 8) * 100}%`, background: 'linear-gradient(90deg,#FFE27A,#F5B323)' }} />
                  </span>
                  <span className="font-bold text-[15px] sm:text-lg whitespace-nowrap" style={{ textShadow: '0 1px 6px rgba(0,0,0,.35)' }}>{journeyDone === 8 ? 'Complete! 🎉' : `${journeyDone} of 8 steps`}</span>
                </div>
              </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)] items-start">
              {/* Steps */}
              <ol className="relative space-y-4" aria-label="Journey steps">
                <span aria-hidden className="absolute left-[22px] sm:left-[31px] top-10 bottom-10 w-1.5 rounded-full" style={{ background: look.dark ? 'rgba(255,255,255,.3)' : '#C9B3DD' }} />
                {JOURNEY.map((id, i) => {
                  const story = STORIES.find((st) => st.id === id)!;
                  const quiz = QUIZZES.find((qz) => qz.storyId === id)!;
                  const read = progress.storiesCompleted.includes(id);
                  const passed = progress.quizzesCompleted.includes(quiz.id);
                  const done = read && passed;
                  return (
                    <li key={id} className="relative flex items-center gap-2 sm:gap-4">
                      <span
                        className="relative z-10 w-[50px] h-[50px] sm:w-[68px] sm:h-[68px] shrink-0 rounded-full flex items-center justify-center text-[22px] sm:text-[28px]"
                        style={
                          done
                            ? { background: 'linear-gradient(180deg,#FFD84D,#F2B630)', border: '4px solid #FFFFFF', boxShadow: '0 6px 14px rgba(0,0,0,.18)' }
                            : { background: '#FFFFFF', border: `4px solid ${PL_COLORS.teal}`, boxShadow: '0 6px 14px rgba(0,0,0,.12)' }
                        }
                        aria-hidden
                      >
                        {done ? <Check className="w-6 h-6 sm:w-[30px] sm:h-[30px]" strokeWidth={3.5} color="#3A2A00" /> : story.emoji}
                      </span>
                      <div className="flex-1 min-w-0 rounded-[22px] p-2.5 sm:p-3 flex items-center gap-3 sm:gap-4" style={{ background: look.card, boxShadow: CLAY, border: '2px solid rgba(255,255,255,.95)' }}>
                        <img src={`/kids-bible/step-${id}.webp`} alt="" className="w-[78px] h-[68px] sm:w-[124px] sm:h-[100px] rounded-2xl object-cover shrink-0" />
                        <div className="min-w-0 flex-1">
                          <span className="inline-block rounded-full px-2.5 py-0.5 text-xs sm:text-sm font-bold" style={{ background: look.dark ? '#D6ECF7' : '#EBDDF7', color: look.heading }}>
                            STEP {i + 1}
                            <span className="sr-only">{done ? ', finished' : ''}</span>
                          </span>
                          <h3 className="mt-1 text-lg sm:text-[1.45rem] font-bold leading-tight" style={{ color: look.heading }}>
                            {story.title}
                          </h3>
                          <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
                            <button
                              type="button"
                              onClick={() => openStory(story, 'journey')}
                              className="min-h-[40px] sm:min-h-[44px] rounded-full px-3 sm:px-3.5 inline-flex items-center gap-1.5 text-sm sm:text-[15px] font-semibold whitespace-nowrap"
                              style={read ? { background: '#D5F2DD', color: '#14532D' } : { background: look.accent, color: '#FFFFFF', boxShadow: BTN }}
                            >
                              {read ? <Check size={17} strokeWidth={3} aria-hidden /> : <BookOpen size={17} aria-hidden />}
                              {read ? 'Story read' : (<><span className="sm:hidden">Read story</span><span className="hidden sm:inline">Read the story</span></>)}
                            </button>
                            <button
                              type="button"
                              onClick={() => openQuiz(quiz, 'journey')}
                              disabled={!read}
                              title={read ? undefined : 'Read the story first'}
                              className="min-h-[40px] sm:min-h-[44px] rounded-full px-3 sm:px-3.5 inline-flex items-center gap-1.5 text-sm sm:text-[15px] font-semibold whitespace-nowrap"
                              style={
                                passed
                                  ? { background: '#D5F2DD', color: '#14532D' }
                                  : read
                                    ? { background: '#FFFFFF', color: look.heading, boxShadow: BTN }
                                    : { background: '#FFFFFF', color: '#6B6476', boxShadow: '0 2px 6px rgba(0,0,0,.08)' }
                              }
                            >
                              {passed ? <Check size={17} strokeWidth={3} aria-hidden /> : read ? <Brain size={17} aria-hidden /> : <Lock size={16} aria-hidden />}
                              {passed ? 'Quiz done' : read ? 'Take the quiz' : (<><span className="sm:hidden">Quiz</span><span className="hidden sm:inline">Quiz after the story</span></>)}
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>

              {/* Side column */}
              <div className="space-y-5">
                <section className="relative overflow-hidden rounded-[24px] min-h-[200px]" style={{ boxShadow: CLAY, border: '2px solid rgba(255,255,255,.95)', background: '#DCEBCB' }}>
                  <img src="/kids-bible/map-card.webp" alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: '100% 50%' }} />
                  <div className="relative p-5 flex flex-col h-full min-h-[200px] max-w-[62%]">
                    <h2 className="flex items-center gap-2 text-xl sm:text-2xl font-bold leading-tight" style={{ color: '#3A0F57' }}>
                      <MapIcon size={26} className="text-teal-700 shrink-0" aria-hidden />
                      Explore the Map
                    </h2>
                    <p className="mt-1 text-base font-medium" style={{ color: '#3A0F57' }}>
                      {progress.placesVisited.length} of {MAP_PLACES.length} places explored
                    </p>
                    <button
                      type="button"
                      onClick={() => go({ name: 'map' })}
                      className="mt-auto self-start min-h-[48px] rounded-full px-6 inline-flex items-center gap-2 bg-white text-[17px] font-bold transition-transform hover:-translate-y-0.5"
                      style={{ color: '#3A0F57', boxShadow: '0 6px 16px rgba(58,15,87,.18)' }}
                    >
                      View Map
                      <ArrowRight size={19} aria-hidden />
                    </button>
                  </div>
                </section>

                <section className="rounded-[24px] p-4 sm:p-5" style={{ background: look.dark ? look.card : 'linear-gradient(180deg,#F3E8FC 0%,#FBF6FE 45%)', boxShadow: CLAY, border: '2px solid rgba(255,255,255,.95)' }}>
                  <h2 className="flex items-center gap-2.5 text-xl sm:text-2xl font-bold" style={{ color: look.heading }}>
                    <span className="text-3xl" aria-hidden>
                      📖
                    </span>
                    Promised Land Verses
                  </h2>
                  <ul className="mt-3 space-y-2.5">
                    {MEMORY_VERSES.filter((v) => v.section === 'promised').map((v) => {
                      const got = progress.versesMemorized.includes(v.id);
                      return (
                        <li key={v.id}>
                          <button
                            type="button"
                            onClick={() => go({ name: 'verse', verse: v, from: 'journey' })}
                            className="w-full min-h-[54px] rounded-2xl px-4 flex items-center justify-between gap-2 bg-white text-left font-bold text-[17px] transition-transform hover:-translate-y-0.5"
                            style={{ color: look.heading, boxShadow: '0 3px 10px rgba(60,30,90,.08)' }}
                          >
                            {v.ref}
                            <span className="inline-flex items-center gap-2 text-base font-semibold">
                              {got ? '⭐ Done' : 'Play'}
                              <span className="w-8 h-8 rounded-full inline-flex items-center justify-center text-white" style={{ background: look.dark ? '#2A9FB8' : '#5B1A86' }}>
                                <Play size={14} fill="currentColor" aria-hidden />
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>
            </div>
          </>
        ) : null}

        {/* --------------------------------- Map --------------------------------- */}
        {screen.name === 'map' ? (
          (() => {
            const sel = MAP_PLACES.find((pl) => pl.id === place) || null;
            const linked = sel?.storyId ? STORIES.find((st) => st.id === sel.storyId) : undefined;
            return (
              <>
                <ListHeader look={look} icon="/kids-bible/map.webp" title="The Promised Land" subtitle="Tap a place on the map to learn what happened there." />
                <p className="-mt-2" style={{ color: look.dark ? 'rgba(255,255,255,.85)' : look.muted }}>
                  🧭 {progress.placesVisited.length} of {MAP_PLACES.length} places explored
                </p>
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px] items-start">
                  <div className="rounded-[28px] p-2" style={{ background: '#FFFFFF', boxShadow: CLAY }}>
                    <PromisedLandMap selected={place} visited={progress.placesVisited} onSelect={visitPlace} />
                  </div>
                  <div id="place-info" aria-live="polite" className="md:sticky md:top-4 scroll-mb-6">
                    {sel ? (
                      <Card look={look} className="p-5 space-y-3">
                        <div className="text-4xl" aria-hidden>
                          {sel.emoji}
                        </div>
                        <h3 className="text-2xl font-bold leading-tight" style={{ color: look.heading }}>
                          {sel.name}
                        </h3>
                        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: look.muted }}>
                          {sel.ref}
                        </p>
                        <p className="text-lg leading-relaxed" style={{ color: look.ink }}>
                          {sel.desc}
                        </p>
                        {linked ? (
                          <Btn look={look} onClick={() => openStory(linked, 'journey')} className="w-full">
                            📖 Read the story
                          </Btn>
                        ) : null}
                      </Card>
                    ) : (
                      <Card look={look} className="p-5 text-center space-y-2">
                        <div className="text-4xl" aria-hidden>
                          👆
                        </div>
                        <p className="text-lg font-semibold" style={{ color: look.heading }}>
                          Pick a place on the map
                        </p>
                        <p style={{ color: look.muted }}>Explore all six to earn the Land Explorer badge.</p>
                      </Card>
                    )}
                  </div>
                </div>
              </>
            );
          })()
        ) : null}

        {/* ------------------------------ Progress ------------------------------ */}
        {screen.name === 'progress' ? (
          <>
            <ListHeader look={look} icon="/kids-bible/trophy.webp" title="My Progress" subtitle="Every story, quiz and verse earns Bible stars and badges. (Church points come from Sunday check-ins.)" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { n: progress.storiesCompleted.length, l: 'Stories', e: '📚' },
                { n: progress.quizzesCompleted.length, l: 'Quizzes', e: '🧠' },
                { n: progress.versesMemorized.length, l: 'Verses', e: '✨' },
                { n: progress.stars, l: 'Bible stars', e: '⭐' },
              ].map((s, i) => (
                <div key={s.l} className="rounded-[22px] p-4 text-center" style={{ background: look.tiles[i], boxShadow: CLAY, color: look.heading }}>
                  <div className="text-3xl" aria-hidden>
                    {s.e}
                  </div>
                  <div className="text-3xl font-bold">{s.n}</div>
                  <div className="text-sm font-semibold" style={{ color: look.muted }}>
                    {s.l}
                  </div>
                </div>
              ))}
            </div>
            <Card look={look} className="p-5 sm:p-6 space-y-4">
              <h3 className="text-xl font-bold" style={{ color: look.heading }}>
                Bible Badges
              </h3>
              <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {BIBLE_BADGES.map((b) => {
                  const on = b.earned(progress);
                  return (
                    <li
                      key={b.id}
                      className="rounded-2xl px-3 py-3 flex items-center gap-2.5 font-semibold"
                      style={{ background: on ? '#FFF6D6' : 'rgba(0,0,0,.05)', color: on ? '#5A3E00' : '#8B8696', boxShadow: on ? BTN : undefined }}
                    >
                      <span className="text-2xl" style={{ filter: on ? undefined : 'grayscale(1)', opacity: on ? 1 : 0.5 }} aria-hidden>
                        {b.emoji}
                      </span>
                      <span className="leading-tight">
                        {b.name}
                        <span className="sr-only">{on ? ' (earned)' : ' (locked)'}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
            <SyncNote look={look} sync={sync} name={name} />
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Reset ${name}’s My Bible progress? Their stars and badges here will start over on every device.`)) {
                    setProgress(resetBibleProgress(childId));
                    pushBibleProgress(childId, {}, true)
                      .then(() => setSync('account'))
                      .catch(() => setSync('device'));
                    setToast('Progress reset');
                  }
                }}
                className="min-h-[44px] rounded-full px-4 text-sm font-semibold underline underline-offset-2"
                style={{ color: look.dark ? 'rgba(255,255,255,.8)' : look.muted }}
              >
                Reset progress (grown-ups)
              </button>
            </div>
          </>
        ) : null}
      </div>

      {toast ? (
        <div role="status" className="fixed left-1/2 bottom-6 -translate-x-1/2 z-50 rounded-full bg-[#1d1530] text-white px-5 py-3 text-base font-semibold shadow-xl">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
