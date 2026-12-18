import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Loader2, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { fetchKidsView, ParentDependentError, type KidsTheme } from '../../lib/parentDependentsClient';
import { BTN, CLAY, FONT, useKidsFont, verseOfTheWeek } from '../../lib/kidsLook';
import {
  BIBLE_BADGES,
  loadBibleProgress,
  MEMORY_VERSES,
  QUIZZES,
  resetBibleProgress,
  saveBibleProgress,
  STORIES,
  TOTAL_ACTIVITIES,
  type BibleProgress,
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
    heading: '#3B1F52',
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
  | { name: 'story'; story: BibleStory }
  | { name: 'quizzes' }
  | { name: 'quiz'; quiz: BibleQuiz }
  | { name: 'verses' }
  | { name: 'verse'; verse: MemoryVerse }
  | { name: 'progress' };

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
        className="w-full min-h-[76px] flex items-center gap-4 rounded-[22px] px-4 py-3 text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ background: look.card, boxShadow: CLAY, border: '2px solid rgba(255,255,255,.9)', color: look.ink }}
      >
        <span className="w-14 h-14 rounded-2xl bg-white/80 flex items-center justify-center text-3xl shrink-0" aria-hidden>
          {emoji}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-lg font-semibold leading-tight" style={{ color: look.heading }}>
            {title}
          </span>
          <span className="block text-sm truncate" style={{ color: look.muted }}>
            {sub}
          </span>
        </span>
        {done ? (
          <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">⭐ Done</span>
        ) : (
          <ChevronRight size={22} aria-hidden style={{ color: look.muted }} />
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
    setProgress(loadBibleProgress(childId));
    return () => {
      live = false;
    };
  }, [childId]);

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

  const award = (kind: 'storiesCompleted' | 'quizzesCompleted' | 'versesMemorized', id: string, stars: number, msg: string) => {
    if (progress[kind].includes(id)) {
      setToast(msg);
      return;
    }
    const next = { ...progress, [kind]: [...progress[kind], id], stars: progress.stars + stars };
    saveBibleProgress(childId, next);
    setProgress(next);
    setToast(`${msg}  +${stars} ⭐`);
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

  const back =
    screen.name === 'home'
      ? null
      : screen.name === 'story'
        ? () => go({ name: 'stories' })
        : screen.name === 'quiz'
          ? () => go({ name: 'quizzes' })
          : screen.name === 'verse'
            ? () => go({ name: 'verses' })
            : () => go({ name: 'home' });

  return (
    <div className="min-h-screen p-2.5 sm:p-5" style={{ background: look.page, color: look.ink, fontFamily: FONT }}>
      <div className="max-w-3xl mx-auto space-y-4 sm:space-y-5">
        {/* Top bar */}
        <header className="flex items-center gap-2 rounded-full p-1.5" style={{ background: look.bar, boxShadow: CLAY, color: look.barInk }}>
          {back ? (
            <button type="button" onClick={back} className="min-h-[44px] inline-flex items-center gap-1 rounded-full px-3 font-semibold hover:bg-black/5">
              <ChevronLeft size={20} aria-hidden /> Back
            </button>
          ) : (
            <Link to={`/family/kids/${childId}`} className="min-h-[44px] inline-flex items-center gap-1 rounded-full px-3 font-semibold hover:bg-black/5">
              <ChevronLeft size={20} aria-hidden /> Kids View
            </Link>
          )}
          <h1 className="flex-1 text-center text-lg sm:text-xl font-bold truncate">📖 {name}’s Bible</h1>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-3 py-1.5 font-semibold" aria-label={`${progress.stars} stars`}>
            ⭐ {progress.stars}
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
            <Card look={look} className="min-h-[170px]">
              <img src={look.scenery} alt="" aria-hidden className="absolute inset-y-0 right-0 h-full w-[55%] object-cover" style={{ maskImage: 'linear-gradient(90deg,transparent,#000 45%)', WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 45%)' }} />
              <div className="relative p-5 sm:p-7 flex items-center gap-4 max-w-[70%]">
                <img src={look.avatar} alt="" className="hidden sm:block w-20 h-20 rounded-full object-cover border-4 border-white shadow-md shrink-0" />
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold" style={{ color: look.heading }}>
                    Hello, {name}! 👋
                  </h2>
                  <p className="mt-1 text-base sm:text-lg" style={{ color: look.muted }}>
                    Choose an adventure and grow in God’s Word.
                  </p>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {(
                [
                  { s: { name: 'stories' } as Screen, emoji: '📚', title: 'Stories', desc: 'Bible tales, page by page', count: `${progress.storiesCompleted.length}/${STORIES.length}` },
                  { s: { name: 'quizzes' } as Screen, emoji: '🧠', title: 'Quizzes', desc: 'Test what you know', count: `${progress.quizzesCompleted.length}/${QUIZZES.length}` },
                  { s: { name: 'verses' } as Screen, emoji: '✨', title: 'Memory Verses', desc: 'Hide it in your heart', count: `${progress.versesMemorized.length}/${MEMORY_VERSES.length}` },
                  { s: { name: 'progress' } as Screen, emoji: '🏆', title: 'My Progress', desc: 'Stars & badges', count: `⭐ ${progress.stars}` },
                ]
              ).map((m, i) => (
                <button
                  key={m.title}
                  type="button"
                  onClick={() => go(m.s)}
                  className="rounded-[26px] p-4 sm:p-5 text-left flex flex-col gap-1 min-h-[150px] transition-transform hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ background: look.tiles[i], boxShadow: CLAY, border: '2px solid rgba(255,255,255,.9)', color: look.heading }}
                >
                  <span className="flex items-start justify-between">
                    <span className="text-4xl sm:text-5xl" aria-hidden>
                      {m.emoji}
                    </span>
                    <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-sm font-semibold">{m.count}</span>
                  </span>
                  <span className="mt-auto text-xl sm:text-2xl font-bold leading-tight">{m.title}</span>
                  <span className="text-sm sm:text-base" style={{ color: look.muted }}>
                    {m.desc}
                  </span>
                </button>
              ))}
            </div>

            <Card look={look} className="p-5 sm:p-6 text-center space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: look.muted }}>
                Verse of the Week
              </h3>
              <p className="text-xl sm:text-2xl font-semibold italic leading-snug" style={{ color: look.heading }}>
                “{verse.text}”
              </p>
              <p className="font-semibold" style={{ color: look.muted }}>
                {verse.ref} · KJV
              </p>
              {canSpeak && audioOn ? (
                <Btn look={look} kind="soft" onClick={() => speak(`${verse.text} ${verse.ref}`)}>
                  <Volume2 size={20} aria-hidden /> Listen
                </Btn>
              ) : null}
            </Card>
          </>
        ) : null}

        {/* ------------------------------- Stories ------------------------------ */}
        {screen.name === 'stories' ? (
          <>
            <ScreenTitle look={look}>📚 Bible Stories</ScreenTitle>
            <ul className="space-y-3">
              {STORIES.map((s) => (
                <ListRow
                  key={s.id}
                  look={look}
                  emoji={s.emoji}
                  title={s.title}
                  sub={`Ages ${s.age} · ${s.pages.length} pages`}
                  done={progress.storiesCompleted.includes(s.id)}
                  onClick={() => {
                    setPage(0);
                    go({ name: 'story', story: s });
                  }}
                />
              ))}
            </ul>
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
                    award('storiesCompleted', screen.story.id, 3, 'Great job reading the story! 🌟');
                    go({ name: 'stories' });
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
            <ScreenTitle look={look}>🧠 Fun Quizzes</ScreenTitle>
            <ul className="space-y-3">
              {QUIZZES.map((q) => (
                <ListRow
                  key={q.id}
                  look={look}
                  emoji={q.emoji}
                  title={q.title}
                  sub={`${q.questions.length} questions`}
                  done={progress.quizzesCompleted.includes(q.id)}
                  onClick={() => {
                    setQIndex(0);
                    setQScore(0);
                    setPicked(null);
                    go({ name: 'quiz', quiz: q });
                  }}
                />
              ))}
            </ul>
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
                        award('quizzesCompleted', screen.quiz.id, qScore + 2, `Quiz done! You got ${qScore}/${screen.quiz.questions.length} 🌟`);
                        go({ name: 'quizzes' });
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
            <ScreenTitle look={look}>✨ Memory Verses</ScreenTitle>
            <ul className="space-y-3">
              {MEMORY_VERSES.map((v) => (
                <ListRow key={v.id} look={look} emoji="✨" title={v.ref} sub={v.text} done={progress.versesMemorized.includes(v.id)} onClick={() => go({ name: 'verse', verse: v })} />
              ))}
            </ul>
          </>
        ) : null}

        {screen.name === 'verse' ? (
          <>
            <ScreenTitle look={look}>💖 {screen.verse.ref}</ScreenTitle>
            <MemoryGame key={screen.verse.id} look={look} verse={screen.verse} speak={speak} onPerfect={() => award('versesMemorized', screen.verse.id, 5, 'You memorized it! 💖')} />
          </>
        ) : null}

        {/* ------------------------------ Progress ------------------------------ */}
        {screen.name === 'progress' ? (
          <>
            <ScreenTitle look={look}>🏆 My Progress</ScreenTitle>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { n: progress.storiesCompleted.length, l: 'Stories', e: '📚' },
                { n: progress.quizzesCompleted.length, l: 'Quizzes', e: '🧠' },
                { n: progress.versesMemorized.length, l: 'Verses', e: '✨' },
                { n: progress.stars, l: 'Stars', e: '⭐' },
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
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Reset ${name}’s Bible progress on this device? Stars and badges here will start over.`)) {
                    setProgress(resetBibleProgress(childId));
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
