import React, { useEffect, useRef, useState } from 'react';
import { BookmarkX, CalendarDays, Check, Crown, Flame, Loader2, Medal, Play, RotateCcw, Trash2, Trophy, X } from 'lucide-react';
import { evaluateGuess, outcomeOf, type WofStats } from '../../lib/wordOfFaith/logic';
import { WOF_LAUNCH_DATE, WOF_LEVELS, addDays, daysBetween, formatDisplayDate, gameKey, levelInfo, parseGameKey, wofPuzzleForDate, wofPuzzleForGroup, type WofLevel, type WofPuzzle } from '../../lib/wordOfFaith/puzzles';
import type { LeaderboardData, WofGame, WofPrefs } from '../../lib/wordOfFaith/storage';
import { tileTone } from './Board';
import { Countdown } from './Panels';

// ---- shell --------------------------------------------------------------------------

export const Modal: React.FC<{ open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({ open, title, onClose, children, wide }) => {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-[#0d1a14]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`wof-fade-up max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-[#FFFDF8] shadow-2xl outline-none sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EDE4CF] bg-[#FFFDF8]/95 px-5 py-3.5 backdrop-blur">
          <h2 className="font-fraunces text-xl font-semibold text-[#16251f]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full text-[#3f4a43] hover:bg-[#F4EEE1]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 pb-6 pt-4">{children}</div>
      </div>
    </div>
  );
};

// ---- how to play ----------------------------------------------------------------------

const Example: React.FC<{ word: string; at: number; state: 'correct' | 'present' | 'absent'; hc: boolean; text: React.ReactNode }> = ({ word, at, state, hc, text }) => (
  <div>
    <div className="flex gap-1.5">
      {word.split('').map((ch, i) => (
        <span key={i} className={`flex h-10 w-10 items-center justify-center rounded-md border-2 font-fraunces text-xl font-semibold ${tileTone(i === at ? state : 'empty', hc)}`}>
          {ch}
        </span>
      ))}
    </div>
    <p className="mt-1.5 text-sm text-[#3f4a43]">{text}</p>
  </div>
);

export const HowToPlay: React.FC<{ open: boolean; onClose: () => void; highContrast: boolean }> = ({ open, onClose, highContrast }) => (
  <Modal open={open} title="How to play" onClose={onClose}>
    <div className="space-y-4 text-[15px] text-[#3f4a43]">
      <p>Find today’s <strong>five-letter word of faith</strong> in six tries. Each guess must be a real word. Press Enter to check it.</p>
      <p>After each guess the tiles change colour to show how close you were:</p>
      <Example word="GRACE" at={0} state="correct" hc={highContrast} text={<><strong>G</strong> is in the word and in the right spot.</>} />
      <Example word="FAITH" at={2} state="present" hc={highContrast} text={<><strong>I</strong> is in the word but in the wrong spot.</>} />
      <Example word="PEACE" at={4} state="absent" hc={highContrast} text={<><strong>E</strong> is not in the word.</>} />
      <div className="rounded-xl bg-[#F7F1E3] p-3 text-sm">
        When you finish, today’s <strong>Scripture, reflection and prayer</strong> unlock. A new word comes every day at midnight Uganda time, the same word for the whole PLCC family.
      </div>
      <div>
        <p className="font-semibold text-[#16251f]">Choose your level</p>
        <ul className="mt-1.5 space-y-1.5 text-sm">
          {WOF_LEVELS.map((l) => (
            <li key={l.id}><strong className="text-[#1d372c]">{l.name}</strong> ({l.difficulty}, {l.length} letters, {l.points} {l.points === 1 ? 'pt' : 'pts'}): {l.summary}</li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs text-[#6b746d]">Seed and Disciple are open to everyone and share today’s word, so pick one before your first guess. <strong>Apostle unlocks after you solve 3 words on Disciple, and Prophet unlocks after 3 words on Apostle.</strong> Once unlocked, you can play them every day as well.</p>
      </div>
      <p className="text-sm">Solve any level on the day to grow your <strong>Faith Streak</strong>. Missed a day? Play it from the archive. It counts in your statistics, but not your streak.</p>
    </div>
  </Modal>
);

// ---- statistics -------------------------------------------------------------------------

export const StatsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  stats: WofStats;
  lastAttempts: number | null; // highlight today's row
  finished: boolean;
  levelName: string;
  onShare: () => void;
}> = ({ open, onClose, stats, lastAttempts, finished, levelName, onShare }) => {
  const max = Math.max(1, ...stats.distribution);
  const figure = (value: React.ReactNode, label: string) => (
    <div className="text-center">
      <p className="font-fraunces text-3xl font-bold text-[#16251f]">{value}</p>
      <p className="text-[11px] leading-tight text-[#5b665f]">{label}</p>
    </div>
  );
  return (
    <Modal open={open} title={`Statistics · ${levelName}`} onClose={onClose}>
      <div className="grid grid-cols-4 gap-2">
        {figure(stats.played, 'Played')}
        {figure(`${stats.winPercent}%`, 'Solved')}
        {figure(stats.currentStreak, 'Current streak')}
        {figure(stats.bestStreak, 'Best streak')}
      </div>
      <h3 className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-[#1d372c]">Guess distribution</h3>
      <div className="mt-2 space-y-1.5">
        {stats.distribution.map((n, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span className="w-3 font-semibold text-[#16251f]">{i + 1}</span>
            <div className="flex-1">
              <div
                className={`flex h-6 min-w-[1.75rem] items-center justify-end rounded-md px-2 text-xs font-bold text-white ${lastAttempts === i + 1 ? 'bg-[#C9A35A]' : 'bg-[#1f4a36]'}`}
                style={{ width: `${Math.max(8, (n / max) * 100)}%` }}
              >
                {n}
              </div>
            </div>
          </div>
        ))}
      </div>
      {stats.averageGuesses > 0 && <p className="mt-3 text-sm text-[#5b665f]">Average: {stats.averageGuesses} guesses per solved word</p>}
      <p className="mt-1 text-sm text-[#5b665f]">Leaderboard points this week (all levels): <strong className="text-[#1d372c]">{stats.weekPoints}</strong></p>
      <div className="mt-5 flex flex-col items-center gap-3 border-t border-[#EDE4CF] pt-4 text-sm font-semibold text-[#1d372c] sm:flex-row sm:justify-between">
        <Countdown />
        {finished && (
          <button type="button" onClick={onShare} className="rounded-xl bg-[#1d372c] px-5 py-2.5 text-white hover:bg-[#16251f]">
            Share result
          </button>
        )}
      </div>
    </Modal>
  );
};

// ---- settings ---------------------------------------------------------------------------

const Toggle: React.FC<{ label: string; hint: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }> = ({ label, hint, on, disabled, onChange }) => (
  <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
    <span>
      <span className="block font-semibold text-[#16251f]">{label}</span>
      <span className="block text-sm text-[#5b665f]">{hint}</span>
    </span>
    <span className="relative mt-1 inline-flex shrink-0">
      <input type="checkbox" className="peer sr-only" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="h-7 w-12 rounded-full bg-[#D9D0BC] transition-colors peer-checked:bg-[#1f4a36] peer-focus-visible:ring-2 peer-focus-visible:ring-[#C9A35A]" />
      <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
    </span>
  </label>
);

export const SettingsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  prefs: WofPrefs;
  hardModeLocked: boolean;
  onChange: (p: WofPrefs) => void;
}> = ({ open, onClose, prefs, hardModeLocked, onChange }) => (
  <Modal open={open} title="Settings" onClose={onClose}>
    <div className="divide-y divide-[#EDE4CF]">
      <Toggle label="Hard mode" hint={hardModeLocked ? 'Can only be changed before your first guess of the day.' : 'Green and gold letters must be used in your next guesses.'} on={prefs.hardMode} disabled={hardModeLocked} onChange={(v) => onChange({ ...prefs, hardMode: v })} />
      <Toggle label="Show theme clue" hint="Show a gentle hint above the board." on={prefs.showClue} onChange={(v) => onChange({ ...prefs, showClue: v })} />
      <Toggle label="High contrast colours" hint="Orange and blue tiles, easier for colour blindness." on={prefs.highContrast} onChange={(v) => onChange({ ...prefs, highContrast: v })} />
      <Toggle label="Sounds" hint="Soft taps and chimes." on={prefs.sound} onChange={(v) => onChange({ ...prefs, sound: v })} />
      <Toggle label="Vibration" hint="Small buzz on phones for wrong words and wins." on={prefs.haptics} onChange={(v) => onChange({ ...prefs, haptics: v })} />
    </div>
  </Modal>
);

// ---- leaderboard ------------------------------------------------------------------------

export const LeaderboardModal: React.FC<{ open: boolean; onClose: () => void; data: LeaderboardData | { error: string } | null }> = ({ open, onClose, data }) => {
  const rankIcon = (rank: number) =>
    rank === 1 ? <Crown className="h-5 w-5 text-[#C9A35A]" /> : rank <= 3 ? <Medal className={`h-5 w-5 ${rank === 2 ? 'text-[#9aa3a0]' : 'text-[#b9783f]'}`} /> : <span className="w-5 text-center text-sm font-bold text-[#5b665f]">{rank}</span>;
  return (
    <Modal open={open} title="Church leaderboard" onClose={onClose}>
      {!data ? (
        <div className="flex items-center justify-center gap-2 py-10 text-[#5b665f]">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : 'error' in data ? (
        <p className="rounded-xl bg-[#F7F1E3] p-4 text-sm text-[#3f4a43]">{data.error}</p>
      ) : (
        <>
          <p className="text-sm text-[#5b665f]">
            Week of {formatDisplayDate(data.weekStart, { month: 'long', day: 'numeric' })}. Points for words solved on the day: Seed 1, Disciple 2, Apostle 3, Prophet 4. {data.todaySolvers > 0 && <>{data.todaySolvers} {data.todaySolvers === 1 ? 'member has' : 'members have'} solved today’s word.</>}
          </p>
          {data.rows.length === 0 ? (
            <p className="mt-4 rounded-xl bg-[#F7F1E3] p-4 text-sm text-[#3f4a43]">No one has solved a word this week yet. Be the first!</p>
          ) : (
            <ol className="mt-3 divide-y divide-[#EDE4CF] overflow-hidden rounded-2xl border border-[#EDE4CF]">
              {data.rows.map((r) => (
                <li key={`${r.rank}-${r.name}`} className={`flex items-center gap-3 px-3 py-2.5 ${r.mine ? 'bg-[#F7EFDB]' : 'bg-white'}`}>
                  <span className="flex w-6 justify-center">{rankIcon(r.rank)}</span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1d372c] text-xs font-bold text-[#F3E3BC]">{r.initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-[#16251f]">{r.name}{r.mine && ' (you)'}</span>
                    <span className="block text-xs text-[#5b665f]">avg {r.averageGuesses} guesses</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-bold text-[#1d372c]">{r.points} pts</span>
                    <span className="block text-[11px] text-[#5b665f]">{r.solved} solved</span>
                    {r.streak > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-[#9a6f1f]">
                        <Flame className="h-3 w-3" /> {r.streak}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {data.mine && !data.rows.some((r) => r.mine) && (
            <p className="mt-3 rounded-xl bg-[#F7EFDB] p-3 text-sm text-[#1d372c]">
              You are <strong>No. {data.mine.rank}</strong> of {data.players} this week with {data.mine.points} points.
            </p>
          )}
          <p className="mt-3 text-xs text-[#6b746d]">Only first names and an initial are shown.</p>
        </>
      )}
    </Modal>
  );
};

// ---- archive ----------------------------------------------------------------------------

export const ArchiveModal: React.FC<{
  open: boolean;
  onClose: () => void;
  todayKey: string;
  games: Record<string, WofGame>;
  activeKey: string;
  level: WofLevel;
  onPick: (dateKey: string) => void;
}> = ({ open, onClose, todayKey, games, activeKey, level, onPick }) => {
  const info = levelInfo(level);
  const count = Math.max(0, daysBetween(WOF_LAUNCH_DATE, todayKey)); // past days only
  const days = Array.from({ length: count }, (_, i) => addDays(todayKey, -(i + 1)));
  return (
    <Modal open={open} title={`Archive · ${info.name}`} onClose={onClose}>
      {days.length === 0 ? (
        <p className="rounded-xl bg-[#F7F1E3] p-4 text-sm text-[#3f4a43]">
          Today is the very first Word of Faith. Past puzzles will appear here from tomorrow, so you can catch up on any day you miss.
        </p>
      ) : (
        <ul className="space-y-2">
          {days.map((key) => {
            const p = wofPuzzleForDate(key, level);
            const g = games[gameKey(key, info.group)];
            const outcome = g ? outcomeOf(g.guesses, p.word) : 'playing';
            const status = !g || !g.guesses.length ? 'Not played' : outcome === 'won' ? `Solved in ${g.guesses.length}` : outcome === 'lost' ? 'Missed' : 'In progress';
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onPick(key)}
                  className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition hover:bg-[#F7F1E3] ${key === activeKey ? 'border-[#C9A35A] bg-[#F7EFDB]' : 'border-[#EDE4CF] bg-white'}`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${outcome === 'won' ? 'bg-[#1f4a36] text-white' : outcome === 'lost' ? 'bg-[#E4DFD3] text-[#5b665f]' : 'bg-[#F4EEE1] text-[#1d372c]'}`}>
                    {outcome === 'won' ? <Check className="h-5 w-5" /> : outcome === 'lost' ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[#16251f]">No. {String(p.number).padStart(3, '0')} · {formatDisplayDate(key, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                    <span className="block text-xs text-[#5b665f]">{outcome === 'playing' ? p.theme : `${p.word} · ${p.reference}`}</span>
                  </span>
                  <span className="text-xs font-semibold text-[#9a6f1f]">{status}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 flex items-center gap-1.5 text-xs text-[#6b746d]">
        <CalendarDays className="h-4 w-4" /> Showing {info.name} puzzles ({info.length} letters). Change level on the game card. Archive games count in your statistics, but not your Faith Streak.
      </p>
    </Modal>
  );
};

// ---- saved verses -----------------------------------------------------------------------

export const SavedVersesModal: React.FC<{
  open: boolean;
  onClose: () => void;
  bookmarks: string[];
  journal: Record<string, { text: string }>;
  onRemove: (dateKey: string) => void;
}> = ({ open, onClose, bookmarks, journal, onRemove }) => {
  const [confirming, setConfirming] = useState<string | null>(null);
  const items = [...bookmarks].sort().reverse().map((k) => {
    const { dateKey, group } = parseGameKey(k);
    return { key: k, p: wofPuzzleForGroup(dateKey, group) };
  });
  return (
    <Modal open={open} title="My saved verses" onClose={onClose} wide>
      {items.length === 0 ? (
        <p className="rounded-xl bg-[#F7F1E3] p-4 text-sm text-[#3f4a43]">Tap “Save verse” after you solve a puzzle to keep its Scripture here for memorising and prayer.</p>
      ) : (
        <ul className="space-y-3">
          {items.map(({ key, p }: { key: string; p: WofPuzzle }) => (
            <li key={key} className="rounded-2xl border border-[#EDE4CF] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#B8892F]">{p.word} · {formatDisplayDate(p.dateKey, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                  <p className="font-fraunces mt-1 italic text-[#16251f]">“{p.text}”</p>
                  <p className="mt-1 text-sm font-semibold text-[#9a6f1f]">{p.reference} · KJV</p>
                  {journal[p.dateKey]?.text && <p className="mt-2 rounded-lg bg-[#F7F1E3] p-2 text-sm text-[#3f4a43]">{journal[p.dateKey].text}</p>}
                </div>
                {confirming === key ? (
                  <button type="button" onClick={() => { onRemove(key); setConfirming(null); }} className="shrink-0 rounded-lg bg-[#8a2b2b] px-2.5 py-1.5 text-xs font-semibold text-white">
                    <Trash2 className="mr-1 inline h-3.5 w-3.5" />Remove
                  </button>
                ) : (
                  <button type="button" onClick={() => setConfirming(key)} aria-label={`Remove ${p.reference}`} className="shrink-0 rounded-lg p-2 text-[#5b665f] hover:bg-[#F4EEE1]">
                    <BookmarkX className="h-5 w-5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

// ---- finished banner (under the board) -------------------------------------------------------

export const ResultBanner: React.FC<{ puzzle: WofPuzzle; guesses: string[]; isToday: boolean; onStats: () => void }> = ({ puzzle, guesses, isToday, onStats }) => {
  const outcome = outcomeOf(guesses, puzzle.word);
  if (outcome === 'playing') return null;
  const praise = ['Glorious!', 'Wonderful!', 'Well done!', 'Faithful!', 'Steady!', 'Persevered!'][guesses.length - 1] || 'Well done!';
  return (
    <div role="status" className={`wof-fade-up rounded-2xl border p-4 text-center ${outcome === 'won' ? 'border-[#C9A35A] bg-[#F7EFDB]' : 'border-[#E6DCC6] bg-[#F4EEE1]'}`}>
      <p className="font-fraunces text-xl font-bold text-[#16251f]">
        {outcome === 'won' ? <><Trophy className="mr-1.5 inline h-5 w-5 text-[#C9A35A]" />{praise}</> : <>The word was {puzzle.word}</>}
      </p>
      <p className="mt-1 text-sm text-[#3f4a43]">
        {outcome === 'won' ? `You found ${puzzle.word} in ${guesses.length} ${guesses.length === 1 ? 'guess' : 'guesses'} on ${levelInfo(puzzle.level).name} (+${levelInfo(puzzle.level).points}).` : 'Keep going. Tomorrow is a new word, and His mercies are new every morning.'}
        {' '}Today’s verse is now unlocked.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm font-semibold text-[#1d372c]">
        {isToday && <Countdown />}
        <button type="button" onClick={onStats} className="underline decoration-[#C9A35A] underline-offset-4">See statistics</button>
      </div>
      {/* tiny replay of the board pattern for the record */}
      <div className="mt-3 flex flex-col items-center gap-0.5" aria-hidden="true">
        {guesses.map((g, i) => (
          <div key={i} className="flex gap-0.5">
            {evaluateGuess(g, puzzle.word).map((s, j) => (
              <span key={j} className={`h-2.5 w-2.5 rounded-[2px] ${s === 'correct' ? 'bg-[#1f4a36]' : s === 'present' ? 'bg-[#D4A64A]' : 'bg-[#CFC8BA]'}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
