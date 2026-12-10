import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ExternalLink,
  Flame,
  Lock,
  NotebookPen,
  Share2,
  Target,
  Timer,
  Trophy,
} from 'lucide-react';
import type { WofStats } from '../../lib/wordOfFaith/logic';
import { WOF_LEVELS, levelInfo, msUntilNextPuzzle, type WofLevel, type WofPuzzle } from '../../lib/wordOfFaith/puzzles';
import type { WofJournalEntry } from '../../lib/wordOfFaith/storage';

export const CARD = 'rounded-2xl border border-[#E6DCC6] bg-[#FFFDF8] shadow-[0_10px_30px_-18px_rgba(22,37,31,0.35)]';

/** Gold laurel sprig, like the mockups. */
const Laurel: React.FC<{ flip?: boolean; className?: string }> = ({ flip, className = '' }) => (
  <svg viewBox="0 0 24 40" aria-hidden="true" className={`text-[#C9A35A] ${flip ? '-scale-x-100' : ''} ${className}`} fill="currentColor">
    <path d="M17 39 C8 32 5 22 9 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    {[
      [9.2, 9, -35], [7.6, 15, -25], [7, 21, -15], [7.6, 27, -5], [9.6, 32.5, 8],
    ].map(([x, y, r], i) => (
      <g key={i}>
        <ellipse cx={x - 3.2} cy={y} rx="3.4" ry="1.5" transform={`rotate(${r - 20} ${x - 3.2} ${y})`} />
        <ellipse cx={x + 3.4} cy={y - 1.5} rx="3.4" ry="1.5" transform={`rotate(${-r - 50} ${x + 3.4} ${y - 1.5})`} />
      </g>
    ))}
  </svg>
);

// ---- hero -------------------------------------------------------------------------

export const Hero: React.FC<{ number: number; archiveDate?: string | null; onBackToToday?: () => void }> = ({ number, archiveDate, onBackToToday }) => {
  const chip = (
    <span className="inline-flex items-center rounded-full border border-[#C9A35A] bg-[#1d372c]/95 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#F3E3BC] shadow-md sm:px-6 sm:text-xs">
      {archiveDate ? `Archive · ${archiveDate}` : 'Daily Challenge'} · No. {String(number).padStart(3, '0')}
    </span>
  );
  return (
    <section aria-label="Word of Faith" className="overflow-hidden rounded-2xl sm:rounded-3xl">
      {/* Phones: green panel with the Bible artwork (mockup 2) */}
      <div className="relative bg-gradient-to-br from-[#1d4a35] via-[#1d372c] to-[#16251f] px-5 pb-5 pt-5 text-white sm:hidden">
        <img src="/word-of-faith/bible-art.webp" alt="" width={400} height={447} className="absolute inset-y-0 right-0 h-full w-[52%] object-cover opacity-90" decoding="async" />
        <div className="absolute inset-y-0 right-0 w-[60%] bg-gradient-to-r from-[#1d372c] via-[#1d372c]/70 to-transparent" aria-hidden="true" />
        <div className="relative">
          <p className="whitespace-nowrap text-[9px] font-bold uppercase tracking-[0.2em] text-[#E8D8B2] min-[380px]:text-[10px]">Promised Land Christian Center</p>
          <h1 className="font-fraunces mt-1 text-[2.1rem] font-bold leading-none">
            Word of <span className="text-[#E4C98F]">Faith</span>
          </h1>
          <p className="mt-1.5 max-w-[15rem] text-[13px] italic text-white/90">Discover the Word. Strengthen your faith.</p>
          <div className="mt-3">{chip}</div>
        </div>
      </div>
      {/* Tablet & desktop: the sunrise banner (title is part of the artwork) */}
      <div className="relative hidden sm:block">
        <picture>
          <source media="(max-width: 900px)" srcSet="/word-of-faith/banner-sm.webp" />
          <img src="/word-of-faith/banner.webp" alt="Word of Faith — Discover the Word. Strengthen your faith." width={1600} height={533} className="block h-auto w-full" decoding="async" />
        </picture>
        <p className="absolute left-1/2 top-[7%] -translate-x-1/2 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.35em] text-[#1d372c] md:text-xs">
          Promised Land Christian Center
        </p>
        <div className="absolute bottom-[6%] left-1/2 -translate-x-1/2">{chip}</div>
      </div>
      {archiveDate && onBackToToday && (
        <button
          type="button"
          onClick={onBackToToday}
          className="flex w-full items-center justify-center gap-1.5 bg-[#C9A35A] py-2 text-sm font-semibold text-[#16251f] hover:bg-[#d6b46d]"
        >
          <ChevronLeft className="h-4 w-4" /> Back to today’s puzzle
        </button>
      )}
    </section>
  );
};

// ---- faith streak + weekly goal -------------------------------------------------------

export const StreakCard: React.FC<{ stats: WofStats; onOpenStats: () => void }> = ({ stats, onOpenStats }) => (
  <section className={`${CARD} overflow-hidden`}>
    <div className="flex items-center justify-center gap-2 bg-[#1d372c] px-4 py-3 text-white">
      <Flame className="h-5 w-5 text-[#E4B04A]" fill="#E4B04A" />
      <h2 className="font-fraunces text-lg font-semibold">Faith Streak</h2>
    </div>
    <div className="px-5 pb-5 pt-4">
      <div className="flex items-center justify-center gap-3">
        <Laurel className="h-9 w-6" />
        <p className="font-fraunces text-3xl font-bold text-[#16251f]">
          {stats.currentStreak} {stats.currentStreak === 1 ? 'Day' : 'Days'}
        </p>
        <Laurel flip className="h-9 w-6" />
      </div>
      <p className="mt-1 text-center text-xs text-[#5b665f]">Best streak: {stats.bestStreak} {stats.bestStreak === 1 ? 'day' : 'days'}</p>
      <ol className="mt-3 flex justify-center gap-2" aria-label="This week">
        {stats.weekDays.map((d) => (
          <li key={d.dateKey} className="flex flex-col items-center gap-1">
            <span
              className={[
                'flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors',
                d.won ? 'border-[#1f4a36] bg-[#1f4a36] text-white' : d.done ? 'border-[#BFB8AA] bg-[#E4DFD3] text-[#5b665f]' : 'border-[#E6DCC6] bg-[#F4EEE1] text-transparent',
                d.isToday ? 'ring-2 ring-[#C9A35A] ring-offset-2 ring-offset-[#FFFDF8]' : '',
              ].join(' ')}
              aria-label={`${d.dateKey}: ${d.won ? 'solved' : d.done ? 'played' : 'not played'}`}
            >
              <Check className="h-4 w-4" strokeWidth={3} />
            </span>
            <span className={`text-[10px] font-semibold ${d.isToday ? 'text-[#1d372c]' : 'text-[#8a918b]'}`}>{d.label}</span>
          </li>
        ))}
      </ol>
      <div className="my-4 h-px bg-[#E6DCC6]" />
      <div className="flex items-start gap-3">
        <Target className="mt-0.5 h-7 w-7 shrink-0 text-[#C9A35A]" />
        <div className="min-w-0 flex-1">
          <p className="font-fraunces text-base font-semibold text-[#16251f]">Weekly Goal</p>
          <p className="text-sm text-[#3f4a43]">{stats.weekCompleted} of 7 Days</p>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#ECE5D6]" role="progressbar" aria-valuemin={0} aria-valuemax={7} aria-valuenow={stats.weekCompleted}>
            <div className="h-full rounded-full bg-[#1f4a36] transition-[width] duration-500" style={{ width: `${(stats.weekCompleted / 7) * 100}%` }} />
          </div>
        </div>
      </div>
      <button type="button" onClick={onOpenStats} className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E6DCC6] py-2 text-sm font-semibold text-[#1d372c] hover:bg-[#F4EEE1]">
        <Trophy className="h-4 w-4 text-[#C9A35A]" /> My statistics
      </button>
    </div>
  </section>
);

// ---- countdown ------------------------------------------------------------------------

export const Countdown: React.FC = () => {
  const [ms, setMs] = useState(() => msUntilNextPuzzle());
  useEffect(() => {
    const t = window.setInterval(() => setMs(msUntilNextPuzzle()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const s = Math.floor(ms / 1000);
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <Timer className="h-4 w-4 text-[#C9A35A]" /> Next word in {hh}:{mm}:{ss}
    </span>
  );
};

// ---- scripture --------------------------------------------------------------------------

interface ScriptureProps {
  puzzle: WofPuzzle;
  unlocked: boolean;
  compact?: boolean;
  bookmarked: boolean;
  onToggleBookmark: () => void;
  bibleUrl: string;
}

export const ScriptureCard: React.FC<ScriptureProps> = ({ puzzle, unlocked, compact, bookmarked, onToggleBookmark, bibleUrl }) => (
  <section className={`${CARD} overflow-hidden`}>
    {!compact && (
      <div className="relative h-36 overflow-hidden lg:h-44">
        <img src="/word-of-faith/bible-art.webp" alt="" width={400} height={447} className="h-full w-full object-cover object-[50%_70%]" decoding="async" loading="lazy" />
      </div>
    )}
    <div className={compact ? 'p-4' : 'px-5 pb-5 pt-4'}>
      <div className={`flex items-center gap-2.5 ${compact ? '' : 'justify-center'}`}>
        <BookOpen className="h-7 w-7 shrink-0 text-[#B8892F]" strokeWidth={1.6} />
        <h2 className="font-fraunces text-xl font-semibold text-[#16251f]">Today’s Scripture</h2>
      </div>
      {!compact && <div className="mx-auto my-3 h-px w-3/4 bg-[#E1CF9F]" />}
      {unlocked ? (
        <div className="wof-fade-up">
          <blockquote className={`font-fraunces italic leading-relaxed text-[#16251f] ${compact ? 'mt-2 text-base' : 'text-center text-lg'}`}>
            “{puzzle.text}”
          </blockquote>
          <p className={`mt-2 font-semibold text-[#9a6f1f] ${compact ? 'text-sm' : 'text-center'}`}>
            {puzzle.reference} · KJV
          </p>
          <div className={`mt-3 flex flex-wrap gap-2 ${compact ? '' : 'justify-center'}`}>
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-pressed={bookmarked}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E1CF9F] bg-white px-3 py-1.5 text-xs font-semibold text-[#1d372c] hover:bg-[#F7EFDB]"
            >
              {bookmarked ? <BookmarkCheck className="h-4 w-4 text-[#B8892F]" /> : <Bookmark className="h-4 w-4" />}
              {bookmarked ? 'Saved verse' : 'Save verse'}
            </button>
            <a
              href={bibleUrl}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E1CF9F] bg-white px-3 py-1.5 text-xs font-semibold text-[#1d372c] hover:bg-[#F7EFDB]"
            >
              <ExternalLink className="h-4 w-4" /> Read in PLCC Bible
            </a>
          </div>
        </div>
      ) : (
        <div className={`mt-2 flex items-start gap-3 rounded-xl bg-[#F7F1E3] p-3 ${compact ? '' : 'text-left'}`}>
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#B8892F]" />
          <p className="text-sm text-[#3f4a43]">
            Finish today’s puzzle to unlock the verse, so it doesn’t give the word away.
            <span className="mt-1 block text-xs text-[#6b746d]">Theme: {puzzle.theme}</span>
          </p>
        </div>
      )}
    </div>
  </section>
);

// ---- reflection + journal -------------------------------------------------------------

interface ReflectionProps {
  puzzle: WofPuzzle;
  entry?: WofJournalEntry;
  onSave: (text: string) => void;
}

export const ReflectionCard: React.FC<ReflectionProps> = ({ puzzle, entry, onSave }) => {
  const [draft, setDraft] = useState(entry?.text || '');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setDraft(entry?.text || '');
  }, [puzzle.dateKey, entry?.text]);
  return (
    <section className={`${CARD} wof-fade-up p-5`}>
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#B8892F]">Daily reflection</p>
      <h3 className="font-fraunces mt-1 text-xl font-semibold text-[#16251f]">{puzzle.reflectionTitle}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-[#3f4a43]">{puzzle.reflection}</p>
      <div className="mt-3 rounded-xl border-l-4 border-[#C9A35A] bg-[#F7F1E3] p-3">
        <p className="text-xs font-bold uppercase tracking-wide text-[#1d372c]">Prayer</p>
        <p className="font-fraunces mt-1 italic text-[#16251f]">{puzzle.prayer}</p>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#1d372c]" htmlFor="wof-journal">
        <NotebookPen className="h-4 w-4 text-[#B8892F]" /> My journal (only you can see this)
      </label>
      <textarea
        id="wof-journal"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setSaved(false);
        }}
        rows={3}
        maxLength={2000}
        placeholder="What is God saying to you through today’s verse?"
        className="mt-2 w-full resize-y rounded-xl border border-[#E6DCC6] bg-white p-3 text-[15px] text-[#16251f] outline-none focus:border-[#C9A35A] focus:ring-2 focus:ring-[#C9A35A]/30"
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-[#6b746d]" aria-live="polite">
          {saved ? 'Saved on this device.' : entry?.updatedAt ? `Last saved ${new Date(entry.updatedAt).toLocaleDateString()}` : ''}
        </span>
        <button
          type="button"
          disabled={draft.trim() === (entry?.text || '').trim()}
          onClick={() => {
            onSave(draft.trim());
            setSaved(true);
          }}
          className="rounded-xl bg-[#1d372c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16251f] disabled:opacity-40"
        >
          Save
        </button>
      </div>
    </section>
  );
};

// ---- share ------------------------------------------------------------------------------

export const ShareButton: React.FC<{ disabled: boolean; onShare: () => void; label?: string }> = ({ disabled, onShare, label }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onShare}
    className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#1d372c] px-5 py-4 text-lg font-semibold text-white shadow-[0_10px_24px_-12px_rgba(22,37,31,0.7)] transition hover:bg-[#16251f] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
  >
    <Share2 className="h-6 w-6" /> {label || 'Share your achievement'}
  </button>
);

// ---- level picker -----------------------------------------------------------------------

export type LevelStatus = 'none' | 'playing' | 'won' | 'lost';

export const LevelPicker: React.FC<{
  level: WofLevel;
  status: Record<WofLevel, LevelStatus>;
  locks: Record<WofLevel, { unlocked: boolean; have: number; need: number; from: WofLevel | null }>;
  onPick: (level: WofLevel) => void;
}> = ({ level, status, locks, onPick }) => {
  const sprouts = [1, 2, 3, 4];
  return (
    <div>
      <div role="radiogroup" aria-label="Choose your level" className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[#F1EADB] p-1.5 sm:gap-2">
        {WOF_LEVELS.map((l, i) => {
          const on = l.id === level;
          const st = status[l.id];
          const lock = locks[l.id];
          const locked = !lock.unlocked;
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-disabled={locked}
              aria-label={locked ? `${l.name}, locked: ${lock.have} of ${lock.need} ${levelInfo(lock.from).name} words solved` : undefined}
              onClick={() => onPick(l.id)}
              className={[
                'relative flex min-w-0 flex-col items-center rounded-xl px-1 py-2 text-center transition',
                on ? 'bg-[#1d372c] text-white shadow-md' : locked ? 'text-[#1d372c]/55 hover:bg-white/40' : 'text-[#1d372c] hover:bg-white/70',
              ].join(' ')}
            >
              {locked && (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#1d372c] text-[#E4C98F]">
                  <Lock className="h-2.5 w-2.5" strokeWidth={3} />
                </span>
              )}
              <span className="flex gap-0.5" aria-hidden="true">
                {sprouts.map((n) => (
                  <span key={n} className={`h-1.5 w-1.5 rounded-full ${n <= i + 1 ? (on ? 'bg-[#E4C98F]' : 'bg-[#C9A35A]') : on ? 'bg-white/25' : 'bg-[#D9CFB8]'}`} />
                ))}
              </span>
              <span className="font-fraunces mt-1 text-sm font-semibold leading-tight sm:text-base">{l.name}</span>
              <span className={`text-[10px] font-semibold leading-tight sm:text-[11px] ${on ? 'text-[#E8D8B2]' : 'text-[#6b746d]'}`}>
                {locked ? `${lock.have}/${lock.need} to unlock` : `${l.difficulty} · ${l.length}`}
              </span>
              {(st === 'won' || st === 'lost') && (
                <span
                  className={`absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full ${st === 'won' ? 'bg-[#C9A35A] text-[#16251f]' : 'bg-[#BFB8AA] text-white'}`}
                  aria-label={st === 'won' ? 'solved today' : 'finished today'}
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-xs text-[#5b665f]">
        <strong className="text-[#1d372c]">{levelInfo(level).name}:</strong> {levelInfo(level).summary}{' '}
        <span className="whitespace-nowrap text-[#9a6f1f]">+{levelInfo(level).points} {levelInfo(level).points === 1 ? 'point' : 'points'}</span>
      </p>
    </div>
  );
};
