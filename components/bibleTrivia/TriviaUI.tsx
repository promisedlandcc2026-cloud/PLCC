/**
 * Who Knows the Bible Better? — screens (home, play, results, leaderboard, progress).
 * Same PLCC look as Word of Faith: ivory cards, forest green, gold, Fraunces headings.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronRight,
  Clock,
  Crown,
  Divide,
  Flame,
  Lock,
  Lightbulb,
  Loader2,
  Medal,
  Search,
  Share2,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  BADGE_DEFINITIONS,
  DIFFICULTY_UNLOCK,
  ROUND_SIZES,
  difficultyUnlocked,
  TIMER_CHOICES,
  TRIVIA_CATEGORIES,
  formatDuration,
  questionById,
  searchQuestions,
  type TriviaProfileStats,
} from '../../lib/bibleTrivia/engine';
import type { DailyVerseEntry } from '../../lib/bibleTrivia/dailyVerses';
import type { ChallengeInfo, SavedVerse, TriviaBoard, TriviaPrefs } from '../../lib/bibleTrivia/client';
import type { PowerUp, TriviaAnswer, TriviaCategory, TriviaQuestion, TriviaRoundResult } from '../../lib/bibleTrivia/types';
import type { BadgeDefinition } from '../../lib/bibleTrivia/badges';
import { Countdown } from '../wordOfFaith/Panels';

export const CARD = 'rounded-2xl border border-[#E6DCC6] bg-[#FFFDF8] shadow-[0_10px_30px_-18px_rgba(22,37,31,0.35)]';
const PILL_ON = 'bg-[#1d372c] text-white border-[#1d372c]';
const PILL_OFF = 'bg-white text-[#1d372c] border-[#E6DCC6] hover:border-[#C9A35A]';

export const CATEGORY_INFO: Record<TriviaCategory | 'Mixed', { image: string; blurb: string }> = {
  'Old Testament': { image: '/bible-trivia/old-testament.webp', blurb: 'Genesis to Malachi: the law, history and prophets' },
  'New Testament': { image: '/bible-trivia/new-testament.webp', blurb: 'Gospels, Acts, the letters and Revelation' },
  Psalms: { image: '/bible-trivia/psalms.webp', blurb: 'Songs, prayers and praise' },
  Parables: { image: '/bible-trivia/parables.webp', blurb: 'The stories Jesus told' },
  Mixed: { image: '/bible-trivia/crest.webp', blurb: 'A bit of everything' },
};

// ---- sound ------------------------------------------------------------------------------

let ctx: AudioContext | null = null;
export function tone(kind: 'correct' | 'streak' | 'wrong' | 'finish', on: boolean) {
  if (!on || typeof window === 'undefined') return;
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    ctx = ctx || new C();
    if (ctx.state === 'suspended') void ctx.resume();
    const notes = { correct: [523.25, 659.25], streak: [523.25, 659.25, 783.99, 1046.5], wrong: [261.63, 220], finish: [523.25, 659.25, 783.99] }[kind];
    const now = ctx.currentTime;
    notes.forEach((f, i) => {
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + i * 0.075;
      o.type = kind === 'wrong' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.26);
    });
  } catch {
    /* audio is optional */
  }
}

const Dots: React.FC<{ n: number; max?: number; light?: boolean }> = ({ n, max = 3, light }) => (
  <span className="inline-flex gap-0.5" aria-label={`Difficulty ${n} of ${max}`}>
    {Array.from({ length: max }, (_, i) => (
      <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < n ? 'bg-[#C9A35A]' : light ? 'bg-white/30' : 'bg-[#E1D7C2]'}`} />
    ))}
  </span>
);

// ---- hero + tabs ------------------------------------------------------------------------

export type TriviaTab = 'play' | 'board' | 'progress';

export const TriviaHero: React.FC<{ tab: TriviaTab; onTab: (t: TriviaTab) => void; compact?: boolean }> = ({ tab, onTab, compact }) => (
  <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl">
    <img src="/bible-trivia/daily-hero.webp" alt="" width={1200} height={670} className="absolute inset-0 h-full w-full object-cover" decoding="async" />
    <div className="absolute inset-0 bg-gradient-to-r from-[#16251f]/95 via-[#1d372c]/85 to-[#1d372c]/40" aria-hidden="true" />
    <div className={`relative px-5 text-white sm:px-8 ${compact ? 'py-4' : 'py-6 sm:py-9'}`}>
      <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#E8D8B2] sm:text-xs">Promised Land Christian Center · KJV</p>
      <h1 className={`font-fraunces font-bold leading-tight ${compact ? 'mt-0.5 text-2xl' : 'mt-1 text-3xl sm:text-5xl'}`}>
        Who Knows the Bible <span className="text-[#E4C98F]">Better?</span>
      </h1>
      {!compact && <p className="mt-2 max-w-xl text-sm text-white/85 sm:text-base">Test your Bible knowledge, learn a verse with every answer, and challenge your church family.</p>}
      <nav className={`flex gap-1.5 ${compact ? 'mt-3' : 'mt-5'}`} aria-label="Trivia sections">
        {([['play', 'Play'], ['board', 'Leaderboard'], ['progress', 'My progress']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onTab(id)}
            aria-current={tab === id ? 'page' : undefined}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:px-4 sm:text-sm ${tab === id ? 'bg-[#C9A35A] text-[#16251f]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  </section>
);

// ---- home -------------------------------------------------------------------------------

interface HomeProps {
  verse: DailyVerseEntry;
  dailyDone: { score: number; correct: number; total: number } | null;
  stats: TriviaProfileStats;
  prefs: TriviaPrefs;
  challenge: ChallengeInfo | null;
  challengeError: string | null;
  onPrefs: (p: TriviaPrefs) => void;
  onDaily: () => void;
  onCategory: (c: TriviaCategory | 'Mixed') => void;
  onChallenge: () => void;
  onStudy: () => void;
  onHelp: () => void;
  onLocked: (message: string) => void;
}

export const HomeScreen: React.FC<HomeProps> = ({ verse, dailyDone, stats, prefs, challenge, challengeError, onPrefs, onDaily, onCategory, onChallenge, onStudy, onHelp, onLocked }) => {
  const creatorScore = challenge?.results.find((r) => r.creator)?.score;
  return (
    <div className="space-y-5">
      {challenge && (
        <section className={`${CARD} wof-fade-up flex flex-col gap-3 border-[#C9A35A] bg-[#FBF3DF] p-4 sm:flex-row sm:items-center sm:justify-between`}>
          <div className="flex items-start gap-3">
            <Swords className="mt-0.5 h-6 w-6 shrink-0 text-[#9a6f1f]" />
            <div>
              <p className="font-fraunces text-lg font-semibold text-[#16251f]">
                {challenge.challenge.mine ? 'Your challenge' : `${challenge.challenge.creator} challenged you!`}
              </p>
              <p className="text-sm text-[#3f4a43]">
                {challenge.challenge.questionIds.length} {challenge.challenge.category} questions
                {creatorScore != null && !challenge.challenge.mine ? <> · Score to beat: <strong>{creatorScore.toLocaleString()}</strong></> : null}
                {challenge.results.length > 1 ? ` · ${challenge.results.length} have played` : ''}
              </p>
            </div>
          </div>
          <button type="button" onClick={onChallenge} className="rounded-xl bg-[#1d372c] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#16251f]">
            {challenge.played || challenge.challenge.mine ? 'See results' : 'Accept challenge'}
          </button>
        </section>
      )}
      {challengeError && <p className="rounded-xl bg-[#F7F1E3] p-3 text-sm text-[#3f4a43]">{challengeError}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        {/* Daily challenge */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex items-center justify-between bg-[#1d372c] px-5 py-3 text-white">
            <h2 className="flex items-center gap-2 font-fraunces text-lg font-semibold">
              <Sparkles className="h-5 w-5 text-[#E4C98F]" /> Daily Challenge
            </h2>
            <span className="flex items-center gap-1 text-xs text-[#E8D8B2]">
              <Flame className="h-4 w-4 text-[#E4B04A]" fill="#E4B04A" /> {stats.dailyStreak} day streak
            </span>
          </div>
          <div className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#B8892F]">Verse of the day · {verse.bookGroup}</p>
            <blockquote className="font-fraunces mt-2 text-lg italic leading-relaxed text-[#16251f]">“{verse.verseText}”</blockquote>
            <p className="mt-1 font-semibold text-[#9a6f1f]">{verse.reference} · KJV</p>
            <p className="mt-2 text-sm text-[#3f4a43]">{verse.reflection}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {dailyDone ? (
                <>
                  <span className="inline-flex items-center gap-2 rounded-xl bg-[#F7EFDB] px-4 py-2.5 text-sm font-semibold text-[#1d372c]">
                    <Check className="h-4 w-4 text-[#1f4a36]" /> Done: {dailyDone.correct}/{dailyDone.total} · {dailyDone.score.toLocaleString()} pts
                  </span>
                  <span className="text-sm font-semibold text-[#1d372c]"><Countdown /></span>
                </>
              ) : (
                <button type="button" onClick={onDaily} className="inline-flex items-center gap-2 rounded-xl bg-[#1d372c] px-5 py-3 text-sm font-semibold text-white shadow-md hover:bg-[#16251f]">
                  Play today’s 5 questions <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="mt-3 text-xs text-[#6b746d]">Same questions for everyone on today’s date. One try each day; new ones at your midnight.</p>
          </div>
        </section>

        {/* Round settings */}
        <section className={`${CARD} p-5`}>
          <h2 className="font-fraunces text-lg font-semibold text-[#16251f]">Your round</h2>
          <Setting label="Questions">
            {ROUND_SIZES.map((n) => (
              <Choice key={n} on={prefs.roundSize === n} onClick={() => onPrefs({ ...prefs, roundSize: n })}>{n}</Choice>
            ))}
          </Setting>
          <Setting label="Difficulty">
            {([[0, 'Any'], [1, 'Easy'], [2, 'Medium'], [3, 'Hard']] as const).map(([d, l]) => {
              const open = difficultyUnlocked(d, stats.correct);
              const need = d === 2 || d === 3 ? DIFFICULTY_UNLOCK[d] : 0;
              return (
                <Choice
                  key={d}
                  on={prefs.difficulty === d}
                  locked={!open}
                  onClick={() =>
                    open
                      ? onPrefs({ ...prefs, difficulty: d })
                      : onLocked(`${l} is locked. Get ${need - stats.correct} more correct ${need - stats.correct === 1 ? 'answer' : 'answers'} to unlock it (${stats.correct}/${need}).`)
                  }
                >
                  {!open && <Lock className="mr-1 inline h-3 w-3" />}
                  {l}
                  {!open && <span className="ml-1 text-[10px] font-normal opacity-80">{Math.min(stats.correct, need)}/{need}</span>}
                </Choice>
              );
            })}
          </Setting>
          <p className="mt-1.5 text-[11px] text-[#6b746d]">Earn levels: Medium after {DIFFICULTY_UNLOCK[2]} correct answers, Hard after {DIFFICULTY_UNLOCK[3]}.</p>
          <Setting label="Timer">
            {TIMER_CHOICES.map((t) => (
              <Choice key={t} on={prefs.timerSec === t} onClick={() => onPrefs({ ...prefs, timerSec: t })}>{t ? `${t}s` : 'Off'}</Choice>
            ))}
          </Setting>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={onStudy} className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DCC6] bg-white px-3 py-1.5 text-sm font-semibold text-[#1d372c] hover:border-[#C9A35A]">
              <Search className="h-4 w-4 text-[#C9A35A]" /> Study by topic
            </button>
            <button type="button" onClick={onHelp} className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DCC6] bg-white px-3 py-1.5 text-sm font-semibold text-[#1d372c] hover:border-[#C9A35A]">
              <Lightbulb className="h-4 w-4 text-[#C9A35A]" /> How to play
            </button>
          </div>
        </section>
      </div>

      <section>
        <h2 className="mb-3 font-fraunces text-xl font-semibold text-[#16251f]">Choose a category</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          {[...TRIVIA_CATEGORIES, 'Mixed' as const].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onCategory(c)}
              className={`${CARD} group overflow-hidden text-left transition hover:-translate-y-0.5 hover:border-[#C9A35A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A35A]`}
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#F1EADB]">
                <img src={CATEGORY_INFO[c].image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              </div>
              <div className="p-3">
                <p className="font-fraunces text-base font-semibold text-[#16251f]">{c === 'Mixed' ? 'Mixed' : c}</p>
                <p className="mt-0.5 text-xs leading-snug text-[#5b665f]">{CATEGORY_INFO[c].blurb}</p>
                {stats.categoryBest[c] != null && <p className="mt-1 text-[11px] font-semibold text-[#9a6f1f]">Best: {stats.categoryBest[c]}%</p>}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

const Setting: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="mt-3">
    <p className="text-xs font-bold uppercase tracking-wide text-[#5b665f]">{label}</p>
    <div className="mt-1.5 flex flex-wrap gap-1.5">{children}</div>
  </div>
);
const Choice: React.FC<{ on: boolean; locked?: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, locked, onClick, children }) => (
  <button type="button" onClick={onClick} aria-pressed={on} aria-disabled={locked} className={`min-w-[3rem] rounded-full border px-3 py-1.5 text-sm font-semibold transition ${on ? PILL_ON : locked ? 'border-dashed border-[#D9CFB8] bg-[#F4EFE4] text-[#8a918b]' : PILL_OFF}`}>
    {children}
  </button>
);

// ---- play -------------------------------------------------------------------------------

interface PlayProps {
  label: string;
  questions: TriviaQuestion[];
  timerSec: number;
  sound: boolean;
  saved: Set<string>;
  onToggleSave: (q: TriviaQuestion) => void;
  onFinish: (answers: TriviaAnswer[]) => void;
  onQuit: () => void;
}

export const PlayScreen: React.FC<PlayProps> = ({ label, questions, timerSec, sound, saved, onToggleSave, onFinish, onQuit }) => {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<TriviaAnswer[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [used, setUsed] = useState<Set<PowerUp>>(new Set());
  const [active, setActive] = useState<PowerUp | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hint, setHint] = useState(false);
  const [left, setLeft] = useState(timerSec);
  const [streak, setStreak] = useState(0);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const started = useRef(Date.now());
  const q = questions[index];

  useEffect(() => {
    started.current = Date.now();
    setLeft(timerSec);
  }, [index, timerSec]);

  const answer = (choice: string) => {
    if (revealed) return;
    const correct = choice === q.correctAnswer;
    const power = active;
    setPicked(choice);
    setRevealed(true);
    setAnswers((a) => [...a, { questionId: q.id, selected: choice, timeMs: Date.now() - started.current, power }]);
    const next = correct ? streak + 1 : 0;
    setStreak(next);
    tone(correct ? (next >= 3 ? 'streak' : 'correct') : 'wrong', sound);
    if (!correct) navigator.vibrate?.(50);
  };

  // Countdown; when it hits zero the question counts as missed.
  useEffect(() => {
    if (!timerSec || revealed) return;
    const t = window.setInterval(() => {
      const remaining = Math.max(0, timerSec - Math.floor((Date.now() - started.current) / 1000));
      setLeft(remaining);
      if (remaining <= 0) answer('');
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, revealed, timerSec]);

  const next = () => {
    if (index + 1 >= questions.length) {
      tone('finish', sound);
      onFinish(answers);
      return;
    }
    setIndex((i) => i + 1);
    setPicked(null);
    setRevealed(false);
    setActive(null);
    setHidden(new Set());
    setHint(false);
  };

  const usePower = (p: PowerUp) => {
    if (used.has(p) || revealed || active) return;
    setUsed((u) => new Set(u).add(p));
    setActive(p);
    if (p === 'fiftyFifty') {
      const wrong = q.options.filter((o) => o !== q.correctAnswer).sort(() => Math.random() - 0.5).slice(0, 2);
      setHidden(new Set(wrong));
    }
    if (p === 'hint') setHint(true);
  };

  // Keyboard: 1-4 / A-D to answer, Enter for next.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (revealed && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        next();
        return;
      }
      const i = '1234'.indexOf(e.key) !== -1 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
      if (!revealed && i >= 0 && q.options[i] && !hidden.has(q.options[i])) answer(q.options[i]);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const pct = timerSec ? (left / timerSec) * 100 : 100;
  const correct = picked === q.correctAnswer;
  const isSaved = saved.has(q.id);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setConfirmQuit(true)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold text-[#5b665f] hover:bg-[#F1EADB]">
          <X className="h-4 w-4" /> Quit
        </button>
        <p className="truncate text-sm font-semibold text-[#1d372c]">{label}</p>
        <span className="inline-flex items-center gap-1 text-sm font-bold text-[#9a6f1f]" aria-label={`Streak ${streak}`}>
          <Flame className="h-4 w-4" fill={streak ? '#E4B04A' : 'none'} /> {streak}
        </span>
      </div>
      <div className="flex gap-1" aria-label={`Question ${index + 1} of ${questions.length}`}>
        {questions.map((_, i) => {
          const a = answers[i];
          const tone2 = a ? (a.selected === questions[i].correctAnswer ? 'bg-[#1f4a36]' : 'bg-[#C46A4A]') : i === index ? 'bg-[#C9A35A]' : 'bg-[#E4DCCB]';
          return <span key={i} className={`h-1.5 flex-1 rounded-full ${tone2}`} />;
        })}
      </div>

      <section className={`${CARD} wof-fade-up p-5 sm:p-7`} key={q.id}>
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#F1EADB] px-3 py-1 text-xs font-semibold text-[#1d372c]">{q.category}</span>
          <span className="flex items-center gap-2 text-xs text-[#5b665f]">
            <Dots n={q.difficulty} /> Question {index + 1} of {questions.length}
          </span>
        </div>
        {timerSec > 0 && (
          <div className="mt-4 flex items-center gap-2">
            <Timer className={`h-4 w-4 ${left <= 5 && !revealed ? 'text-[#C46A4A]' : 'text-[#9a6f1f]'}`} />
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#ECE5D6]">
              <div className={`h-full rounded-full transition-[width] duration-300 ${left <= 5 ? 'bg-[#C46A4A]' : 'bg-[#1f4a36]'}`} style={{ width: `${revealed ? 0 : pct}%` }} />
            </div>
            <span className="w-8 text-right text-sm font-bold tabular-nums text-[#1d372c]">{revealed ? '' : left}</span>
          </div>
        )}
        <h2 className="font-fraunces mt-4 text-xl font-semibold leading-snug text-[#16251f] sm:text-2xl">{q.question}</h2>
        {hint && !revealed && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-[#F7F1E3] px-3 py-2 text-sm text-[#3f4a43]">
            <BookOpen className="h-4 w-4 text-[#C9A35A]" /> Look in <strong>{q.kjvReference}</strong>
          </p>
        )}
        {active === 'double' && !revealed && <p className="mt-3 text-sm font-semibold text-[#9a6f1f]">Double points on this question!</p>}

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const isHidden = hidden.has(o);
            const isRight = revealed && o === q.correctAnswer;
            const isWrongPick = revealed && o === picked && !isRight;
            return (
              <button
                key={o}
                type="button"
                disabled={revealed || isHidden}
                onClick={() => answer(o)}
                className={[
                  'flex min-h-[56px] items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-[15px] font-semibold transition',
                  isRight ? 'border-[#1f4a36] bg-[#1f4a36] text-white' : isWrongPick ? 'border-[#C46A4A] bg-[#FBEAE4] text-[#7a2e18]' : isHidden ? 'border-dashed border-[#E6DCC6] bg-transparent text-transparent' : revealed ? 'border-[#E6DCC6] bg-white text-[#8a918b]' : 'border-[#E6DCC6] bg-white text-[#16251f] hover:border-[#C9A35A] hover:bg-[#FBF6EA] active:scale-[0.99]',
                ].join(' ')}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isRight ? 'bg-white/20 text-white' : isHidden ? 'bg-transparent text-transparent' : 'bg-[#F1EADB] text-[#1d372c]'}`}>
                  {isRight ? <Check className="h-4 w-4" /> : isWrongPick ? <X className="h-4 w-4" /> : 'ABCD'[i]}
                </span>
                {o}
              </button>
            );
          })}
        </div>

        {!revealed ? (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#EDE4CF] pt-4">
            <span className="text-xs font-bold uppercase tracking-wide text-[#5b665f]">Helps (once each round):</span>
            <PowerButton icon={<Divide className="h-4 w-4" />} label="50 / 50" disabled={used.has('fiftyFifty') || !!active} onClick={() => usePower('fiftyFifty')} />
            <PowerButton icon={<BookOpen className="h-4 w-4" />} label="Verse hint" disabled={used.has('hint') || !!active} onClick={() => usePower('hint')} />
            <PowerButton icon={<Zap className="h-4 w-4" />} label="Double points" disabled={used.has('double') || !!active} onClick={() => usePower('double')} />
          </div>
        ) : (
          <div className={`wof-fade-up mt-5 rounded-2xl p-4 ${correct ? 'bg-[#EEF4EF]' : 'bg-[#F7F1E3]'}`} role="status">
            <p className="font-fraunces text-lg font-semibold text-[#16251f]">
              {correct ? (streak >= 3 ? `Correct! ${streak} in a row 🔥` : 'Correct!') : picked ? `The answer is ${q.correctAnswer}` : `Time’s up. The answer is ${q.correctAnswer}`}
            </p>
            <blockquote className="font-fraunces mt-2 italic leading-relaxed text-[#16251f]">“{q.verseText}”</blockquote>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#9a6f1f]">{q.kjvReference} · KJV</span>
              <button type="button" onClick={() => onToggleSave(q)} aria-pressed={isSaved} className="inline-flex items-center gap-1.5 rounded-full border border-[#E1CF9F] bg-white px-3 py-1.5 text-xs font-semibold text-[#1d372c]">
                {isSaved ? <BookmarkCheck className="h-4 w-4 text-[#B8892F]" /> : <Bookmark className="h-4 w-4" />} {isSaved ? 'Saved' : 'Save verse'}
              </button>
            </div>
            <button type="button" onClick={next} autoFocus className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1d372c] py-3 text-base font-semibold text-white hover:bg-[#16251f]">
              {index + 1 >= questions.length ? 'See my results' : 'Next question'} <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </section>

      {confirmQuit && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-[#0d1a14]/55 p-4 sm:items-center">
          <div className={`${CARD} w-full max-w-sm p-5`} role="dialog" aria-modal="true" aria-label="Quit this round?">
            <p className="font-fraunces text-lg font-semibold text-[#16251f]">Quit this round?</p>
            <p className="mt-1 text-sm text-[#5b665f]">Your answers so far won’t be saved.</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setConfirmQuit(false)} className="flex-1 rounded-xl border border-[#E6DCC6] py-2.5 font-semibold text-[#1d372c]">Keep playing</button>
              <button type="button" onClick={onQuit} className="flex-1 rounded-xl bg-[#1d372c] py-2.5 font-semibold text-white">Quit</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const PowerButton: React.FC<{ icon: React.ReactNode; label: string; disabled: boolean; onClick: () => void }> = ({ icon, label, disabled, onClick }) => (
  <button type="button" disabled={disabled} onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A35A]/60 bg-white px-3 py-1.5 text-xs font-semibold text-[#1d372c] transition hover:bg-[#FBF3DF] disabled:cursor-not-allowed disabled:opacity-40">
    <span className="text-[#9a6f1f]">{icon}</span> {label}
  </button>
);

// ---- results ----------------------------------------------------------------------------

interface ResultsProps {
  label: string;
  practice: boolean;
  result: TriviaRoundResult;
  saving: 'saving' | 'saved' | 'offline' | 'error' | 'practice';
  saveError: string | null;
  newBadges: BadgeDefinition[];
  challengeCode: string | null;
  challengeBoard: ChallengeInfo | null;
  canChallenge: boolean;
  makingChallenge: boolean;
  saved: Set<string>;
  onToggleSave: (q: TriviaQuestion) => void;
  onChallenge: () => void;
  onShare: () => void;
  onAgain: () => void;
  onHome: () => void;
}

export const ResultsScreen: React.FC<ResultsProps> = (p) => {
  const pct = Math.round((p.result.correct / Math.max(1, p.result.total)) * 100);
  const praise = pct === 100 ? 'Perfect round!' : pct >= 80 ? 'Well done, Berean!' : pct >= 50 ? 'Good effort!' : 'Keep studying the Word!';
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className={`${CARD} relative overflow-hidden p-6 text-center`}>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#B8892F]">{p.label}</p>
        <Trophy className="mx-auto mt-3 h-10 w-10 text-[#C9A35A]" />
        <h2 className="font-fraunces mt-2 text-3xl font-bold text-[#16251f]">{praise}</h2>
        <p className="font-fraunces mt-3 text-5xl font-bold text-[#1d372c]">{p.result.score.toLocaleString()}</p>
        <p className="text-sm text-[#5b665f]">points</p>
        <div className="mx-auto mt-5 grid max-w-md grid-cols-3 gap-2">
          <Stat value={`${p.result.correct}/${p.result.total}`} label="Correct" />
          <Stat value={p.result.bestStreak} label="Best streak" />
          <Stat value={formatDuration(p.result.durationMs)} label="Time" />
        </div>
        <p className="mt-4 text-xs text-[#6b746d]" aria-live="polite">
          {p.saving === 'saving' && <><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />Saving to the church leaderboard…</>}
          {p.saving === 'saved' && 'Saved to your progress and the church leaderboard.'}
          {p.saving === 'offline' && 'You are offline. This round is kept on your phone and will be saved when you reconnect.'}
          {p.saving === 'practice' && 'Study round: not counted on the leaderboard.'}
          {p.saving === 'error' && (p.saveError || 'This round could not be saved.')}
        </p>
        {p.newBadges.length > 0 && (
          <div className="mt-4 rounded-2xl bg-[#FBF3DF] p-3">
            <p className="text-sm font-semibold text-[#1d372c]"><Award className="mr-1 inline h-4 w-4 text-[#C9A35A]" />New badge{p.newBadges.length > 1 ? 's' : ''}: {p.newBadges.map((b) => b.title).join(', ')}</p>
          </div>
        )}
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={p.onAgain} className="rounded-xl bg-[#1d372c] py-3 font-semibold text-white hover:bg-[#16251f]">Play again</button>
          <button type="button" onClick={p.onShare} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E6DCC6] bg-white py-3 font-semibold text-[#1d372c] hover:border-[#C9A35A]">
            <Share2 className="h-4 w-4" /> Share my score
          </button>
          {p.canChallenge && (
            <button type="button" disabled={p.makingChallenge} onClick={p.onChallenge} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C9A35A] bg-[#FBF3DF] py-3 font-semibold text-[#1d372c] disabled:opacity-60 sm:col-span-2">
              {p.makingChallenge ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
              {p.challengeCode ? 'Share the challenge link again' : 'Challenge a friend with these questions'}
            </button>
          )}
          <button type="button" onClick={p.onHome} className="py-2 text-sm font-semibold text-[#5b665f] underline-offset-4 hover:underline sm:col-span-2">Back to trivia home</button>
        </div>
      </section>

      {p.challengeBoard && (
        <section className={`${CARD} p-5`}>
          <h3 className="flex items-center gap-2 font-fraunces text-lg font-semibold text-[#16251f]"><Swords className="h-5 w-5 text-[#9a6f1f]" /> Challenge results</h3>
          <ol className="mt-3 divide-y divide-[#EDE4CF] overflow-hidden rounded-xl border border-[#EDE4CF]">
            {p.challengeBoard.results.map((r) => (
              <li key={`${r.rank}-${r.name}`} className={`flex items-center gap-3 px-3 py-2.5 ${r.mine ? 'bg-[#F7EFDB]' : 'bg-white'}`}>
                <span className="w-5 text-center text-sm font-bold text-[#5b665f]">{r.rank === 1 ? <Crown className="h-4 w-4 text-[#C9A35A]" /> : r.rank}</span>
                <span className="flex-1 truncate font-semibold text-[#16251f]">{r.name}{r.mine ? ' (you)' : ''}{r.creator ? ' · started it' : ''}</span>
                <span className="text-sm text-[#5b665f]">{r.correct}/{r.total}</span>
                <span className="w-16 text-right text-sm font-bold text-[#1d372c]">{r.score.toLocaleString()}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className={`${CARD} p-5`}>
        <h3 className="font-fraunces text-lg font-semibold text-[#16251f]">Review your answers</h3>
        <ul className="mt-3 space-y-3">
          {p.result.answers.map((a, i) => {
            const q = questionById(a.questionId);
            if (!q) return null;
            const isSaved = p.saved.has(q.id);
            return (
              <li key={a.questionId} className="rounded-xl border border-[#EDE4CF] bg-white p-3">
                <div className="flex items-start gap-2">
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${a.correct ? 'bg-[#1f4a36] text-white' : 'bg-[#FBEAE4] text-[#C46A4A]'}`}>
                    {a.correct ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#16251f]">{i + 1}. {q.question}</p>
                    <p className="mt-1 text-xs text-[#5b665f]">
                      {a.correct ? <>Your answer: <strong className="text-[#1f4a36]">{q.correctAnswer}</strong></> : <>Your answer: {a.selected || 'no answer'} · Correct: <strong className="text-[#1f4a36]">{q.correctAnswer}</strong></>}
                      {a.points ? <> · +{a.points}</> : null}
                    </p>
                    <p className="font-fraunces mt-1.5 text-sm italic text-[#3f4a43]">“{q.verseText}” <span className="not-italic font-semibold text-[#9a6f1f]">{q.kjvReference}</span></p>
                  </div>
                  <button type="button" onClick={() => p.onToggleSave(q)} aria-label={isSaved ? 'Remove saved verse' : 'Save verse'} className="rounded-lg p-1.5 text-[#5b665f] hover:bg-[#F4EEE1]">
                    {isSaved ? <BookmarkCheck className="h-4 w-4 text-[#B8892F]" /> : <Bookmark className="h-4 w-4" />}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};

const Stat: React.FC<{ value: React.ReactNode; label: string }> = ({ value, label }) => (
  <div className="rounded-xl bg-[#F7F1E3] px-2 py-3">
    <p className="font-fraunces text-xl font-bold text-[#16251f]">{value}</p>
    <p className="text-[11px] text-[#5b665f]">{label}</p>
  </div>
);

// ---- leaderboard ------------------------------------------------------------------------

export const BoardScreen: React.FC<{ period: 'week' | 'all'; data: TriviaBoard | { error: string } | null; onPeriod: (p: 'week' | 'all') => void }> = ({ period, data, onPeriod }) => (
  <section className={`${CARD} mx-auto max-w-2xl p-5`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-fraunces text-xl font-semibold text-[#16251f]">Church leaderboard</h2>
      <div className="flex gap-1.5">
        <Choice on={period === 'week'} onClick={() => onPeriod('week')}>This week</Choice>
        <Choice on={period === 'all'} onClick={() => onPeriod('all')}>All time</Choice>
      </div>
    </div>
    {!data ? (
      <p className="flex items-center justify-center gap-2 py-10 text-[#5b665f]"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</p>
    ) : 'error' in data ? (
      <p className="mt-4 rounded-xl bg-[#F7F1E3] p-4 text-sm text-[#3f4a43]">{data.error}</p>
    ) : data.rows.length === 0 ? (
      <p className="mt-4 rounded-xl bg-[#F7F1E3] p-4 text-sm text-[#3f4a43]">No rounds yet {period === 'week' ? 'this week' : ''}. Be the first on the board!</p>
    ) : (
      <>
        <ol className="mt-4 divide-y divide-[#EDE4CF] overflow-hidden rounded-2xl border border-[#EDE4CF]">
          {data.rows.map((r) => (
            <li key={`${r.rank}-${r.name}`} className={`flex items-center gap-3 px-3 py-2.5 ${r.mine ? 'bg-[#F7EFDB]' : 'bg-white'}`}>
              <span className="flex w-6 justify-center">
                {r.rank === 1 ? <Crown className="h-5 w-5 text-[#C9A35A]" /> : r.rank <= 3 ? <Medal className={`h-5 w-5 ${r.rank === 2 ? 'text-[#9aa3a0]' : 'text-[#b9783f]'}`} /> : <span className="text-sm font-bold text-[#5b665f]">{r.rank}</span>}
              </span>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1d372c] text-xs font-bold text-[#F3E3BC]">{r.initials}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-[#16251f]">{r.name}{r.mine ? ' (you)' : ''}</span>
                <span className="block text-xs text-[#5b665f]">{r.rounds} {r.rounds === 1 ? 'round' : 'rounds'} · {r.accuracy}% correct</span>
              </span>
              <span className="text-sm font-bold text-[#1d372c]">{r.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
        {data.mine && !data.rows.some((r) => r.mine) && (
          <p className="mt-3 rounded-xl bg-[#F7EFDB] p-3 text-sm text-[#1d372c]">You are <strong>No. {data.mine.rank}</strong> of {data.players} with {data.mine.score.toLocaleString()} points.</p>
        )}
        <p className="mt-3 text-xs text-[#6b746d]">Only first names and an initial are shown. Study rounds don’t count.</p>
      </>
    )}
  </section>
);

// ---- progress ---------------------------------------------------------------------------

interface ProgressProps {
  stats: TriviaProfileStats;
  badges: BadgeDefinition[];
  history: { mode: string; category: string; score: number; correct: number; total: number; createdAt: string }[];
  saved: SavedVerse[];
  loading: boolean;
  onRemoveSaved: (id: string) => void;
}

export const ProgressScreen: React.FC<ProgressProps> = ({ stats, badges, history, saved, loading, onRemoveSaved }) => {
  const earned = new Set(badges.map((b) => b.id));
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className={`${CARD} p-5`}>
        <h2 className="font-fraunces text-xl font-semibold text-[#16251f]">My progress {loading && <Loader2 className="ml-1 inline h-4 w-4 animate-spin text-[#9a6f1f]" />}</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat value={stats.totalScore.toLocaleString()} label="Total points" />
          <Stat value={stats.gamesPlayed} label="Rounds" />
          <Stat value={`${stats.accuracy}%`} label="Correct" />
          <Stat value={stats.bestStreak} label="Best streak" />
          <Stat value={stats.dailyStreak} label="Daily streak" />
        </div>
      </section>
      <section className={`${CARD} p-5`}>
        <h3 className="font-fraunces text-lg font-semibold text-[#16251f]">Badges ({badges.length}/{BADGE_DEFINITIONS.length})</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {BADGE_DEFINITIONS.map((b) => {
            const on = earned.has(b.id);
            return (
              <li key={b.id} className={`flex items-start gap-3 rounded-xl border p-3 ${on ? 'border-[#C9A35A] bg-[#FBF3DF]' : 'border-[#EDE4CF] bg-white opacity-70'}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${on ? (b.tier === 'gold' ? 'bg-[#C9A35A] text-[#16251f]' : b.tier === 'silver' ? 'bg-[#cfd6d3] text-[#16251f]' : 'bg-[#d9a26d] text-[#16251f]') : 'bg-[#EFEAE0] text-[#9aa09b]'}`}>
                  <Award className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold text-[#16251f]">{b.title}</span>
                  <span className="block text-xs text-[#5b665f]">{b.description}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={`${CARD} p-5`}>
          <h3 className="font-fraunces text-lg font-semibold text-[#16251f]">Saved verses</h3>
          {saved.length === 0 ? (
            <p className="mt-2 text-sm text-[#5b665f]">Tap “Save verse” after any answer to keep it here for memorising.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {saved.map((v) => (
                <li key={v.questionId} className="flex items-start gap-2 rounded-xl border border-[#EDE4CF] bg-white p-3">
                  <p className="font-fraunces flex-1 text-sm italic text-[#16251f]">“{v.text}” <span className="not-italic font-semibold text-[#9a6f1f]">{v.reference}</span></p>
                  <button type="button" onClick={() => onRemoveSaved(v.questionId)} aria-label={`Remove ${v.reference}`} className="rounded-lg p-1 text-[#5b665f] hover:bg-[#F4EEE1]"><X className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={`${CARD} p-5`}>
          <h3 className="font-fraunces text-lg font-semibold text-[#16251f]">Recent rounds</h3>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-[#5b665f]">Your rounds will show here.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#EDE4CF]">
              {history.slice(0, 12).map((h, i) => (
                <li key={i} className="flex items-center gap-3 py-2 text-sm">
                  <Clock className="h-4 w-4 shrink-0 text-[#9a6f1f]" />
                  <span className="min-w-0 flex-1 truncate text-[#16251f]">{h.mode === 'daily' ? 'Daily Challenge' : h.mode === 'challenge' ? `Challenge · ${h.category}` : h.category}</span>
                  <span className="text-[#5b665f]">{h.correct}/{h.total}</span>
                  <span className="w-14 text-right font-semibold text-[#1d372c]">{h.score.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

// ---- study search -----------------------------------------------------------------------

export const StudySearch: React.FC<{ onPractice: (ids: string[], label: string) => void }> = ({ onPractice }) => {
  const [term, setTerm] = useState('');
  const results = useMemo(() => searchQuestions(term), [term]);
  return (
    <div>
      <label className="relative block">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9a6f1f]" />
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          autoFocus
          placeholder="Try David, Psalm 23, shepherd, faith…"
          className="w-full rounded-xl border border-[#E6DCC6] bg-white py-3 pl-9 pr-3 text-[15px] outline-none focus:border-[#C9A35A] focus:ring-2 focus:ring-[#C9A35A]/30"
        />
      </label>
      {term.trim().length >= 2 && (
        <p className="mt-3 text-sm text-[#5b665f]">{results.length} {results.length === 1 ? 'question' : 'questions'} found</p>
      )}
      <ul className="mt-2 max-h-[45vh] space-y-2 overflow-y-auto">
        {results.slice(0, 30).map((q) => (
          <li key={q.id} className="rounded-xl border border-[#EDE4CF] bg-white p-3 text-sm">
            <p className="font-semibold text-[#16251f]">{q.question}</p>
            <p className="mt-0.5 text-xs text-[#9a6f1f]">{q.category} · {q.kjvReference}</p>
          </li>
        ))}
      </ul>
      {results.length > 0 && (
        <button type="button" onClick={() => onPractice(results.slice(0, 15).map((q) => q.id), `Study: “${term.trim()}”`)} className="mt-4 w-full rounded-xl bg-[#1d372c] py-3 font-semibold text-white hover:bg-[#16251f]">
          Practise {Math.min(15, results.length)} {Math.min(15, results.length) === 1 ? 'question' : 'questions'}
        </button>
      )}
      <p className="mt-2 text-xs text-[#6b746d]">Study rounds help you learn. They aren’t counted on the leaderboard.</p>
    </div>
  );
};
