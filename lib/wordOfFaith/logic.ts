/**
 * Word of Faith — game rules, shared by the page, the server and the smoke test.
 */
import { allowedWords } from './words';
import {
  WOF_MAX_ATTEMPTS,
  WOF_WORD_LENGTH,
  addDays,
  daysBetween,
  weekStart,
  type WofPuzzle,
} from './puzzles';

export type LetterState = 'correct' | 'present' | 'absent';
export type KeyState = LetterState | 'unused';

/** Standard duplicate-letter rules: exact matches first, then misplaced letters up to the remaining count. */
export function evaluateGuess(guess: string, answer: string): LetterState[] {
  const g = guess.toUpperCase();
  const a = answer.toUpperCase();
  const out: LetterState[] = Array(WOF_WORD_LENGTH).fill('absent');
  const left: Record<string, number> = {};
  for (let i = 0; i < WOF_WORD_LENGTH; i++) {
    if (g[i] === a[i]) out[i] = 'correct';
    else left[a[i]] = (left[a[i]] || 0) + 1;
  }
  for (let i = 0; i < WOF_WORD_LENGTH; i++) {
    if (out[i] === 'correct') continue;
    if (left[g[i]] > 0) {
      out[i] = 'present';
      left[g[i]] -= 1;
    }
  }
  return out;
}

export function keyboardStates(guesses: string[], answer: string): Record<string, KeyState> {
  const rank: Record<KeyState, number> = { unused: 0, absent: 1, present: 2, correct: 3 };
  const map: Record<string, KeyState> = {};
  for (const guess of guesses) {
    const states = evaluateGuess(guess, answer);
    for (let i = 0; i < guess.length; i++) {
      const ch = guess[i];
      if (rank[states[i]] > rank[map[ch] || 'unused']) map[ch] = states[i];
    }
  }
  return map;
}

export function isAcceptedWord(word: string, answer: string): boolean {
  const w = word.toUpperCase();
  if (w.length !== WOF_WORD_LENGTH || !/^[A-Z]+$/.test(w)) return false;
  return w === answer.toUpperCase() || allowedWords().has(w);
}

/**
 * Hard mode: green letters must stay in place, gold letters must be used again.
 * Returns a friendly message for the first broken rule, or null when the guess is fine.
 */
export function hardModeProblem(guess: string, previous: string[], answer: string): string | null {
  const g = guess.toUpperCase();
  const ordinal = ['1st', '2nd', '3rd', '4th', '5th'];
  for (const prev of previous) {
    const states = evaluateGuess(prev, answer);
    for (let i = 0; i < WOF_WORD_LENGTH; i++) {
      if (states[i] === 'correct' && g[i] !== prev[i]) return `${ordinal[i]} letter must be ${prev[i]}`;
    }
    const need: Record<string, number> = {};
    for (let i = 0; i < WOF_WORD_LENGTH; i++) {
      if (states[i] !== 'absent') need[prev[i]] = (need[prev[i]] || 0) + 1;
    }
    for (const [ch, n] of Object.entries(need)) {
      const have = g.split('').filter((c) => c === ch).length;
      if (have < n) return `Guess must contain ${ch}`;
    }
  }
  return null;
}

export type GameOutcome = 'playing' | 'won' | 'lost';

export function outcomeOf(guesses: string[], answer: string): GameOutcome {
  if (guesses.some((g) => g.toUpperCase() === answer.toUpperCase())) return 'won';
  if (guesses.length >= WOF_MAX_ATTEMPTS) return 'lost';
  return 'playing';
}

export function shareText(puzzle: WofPuzzle, guesses: string[], opts: { hardMode?: boolean; url?: string } = {}): string {
  const outcome = outcomeOf(guesses, puzzle.word);
  const score = outcome === 'won' ? `${guesses.length}/${WOF_MAX_ATTEMPTS}` : `X/${WOF_MAX_ATTEMPTS}`;
  const grid = guesses
    .map((g) =>
      evaluateGuess(g, puzzle.word)
        .map((s) => (s === 'correct' ? '🟩' : s === 'present' ? '🟨' : '⬜'))
        .join(''),
    )
    .join('\n');
  return [
    `PLCC Word of Faith No. ${String(puzzle.number).padStart(3, '0')} · ${score}${opts.hardMode ? '*' : ''}`,
    '',
    grid,
    '',
    `📖 ${puzzle.reference} (KJV)`,
    'Discover the Word. Strengthen your faith.',
    ...(opts.url ? [opts.url] : []),
  ].join('\n');
}

// ---- stats --------------------------------------------------------------------

export interface WofResult {
  dateKey: string;
  won: boolean;
  attempts: number; // guesses used
  /** True when played after the day (from the archive): counts in stats, not in the streak. */
  late?: boolean;
}

export interface WofStats {
  played: number;
  won: number;
  winPercent: number;
  currentStreak: number;
  bestStreak: number;
  averageGuesses: number;
  distribution: [number, number, number, number, number, number];
  weekDays: { dateKey: string; label: string; done: boolean; won: boolean; isToday: boolean }[];
  weekCompleted: number;
}

/**
 * Streak = consecutive Kampala days solved on the day, ending today (or yesterday,
 * so the streak still shows before today's puzzle is played).
 */
export function computeStats(results: WofResult[], todayKey: string): WofStats {
  const byDay = new Map<string, WofResult>();
  for (const r of results) byDay.set(r.dateKey, r);
  const all = [...byDay.values()];
  const wins = all.filter((r) => r.won);
  const distribution: WofStats['distribution'] = [0, 0, 0, 0, 0, 0];
  for (const r of wins) if (r.attempts >= 1 && r.attempts <= 6) distribution[r.attempts - 1] += 1;

  const onTimeWin = (key: string) => {
    const r = byDay.get(key);
    return !!r && r.won && !r.late;
  };
  let currentStreak = 0;
  let cursor = onTimeWin(todayKey) ? todayKey : addDays(todayKey, -1);
  while (onTimeWin(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  const winDays = all.filter((r) => r.won && !r.late).map((r) => r.dateKey).sort();
  let bestStreak = 0;
  let run = 0;
  for (let i = 0; i < winDays.length; i++) {
    run = i > 0 && daysBetween(winDays[i - 1], winDays[i]) === 1 ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
  }

  const monday = weekStart(todayKey);
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const weekDays = labels.map((label, i) => {
    const dateKey = addDays(monday, i);
    const r = byDay.get(dateKey);
    return { dateKey, label, done: !!r, won: !!r?.won, isToday: dateKey === todayKey };
  });

  return {
    played: all.length,
    won: wins.length,
    winPercent: all.length ? Math.round((wins.length / all.length) * 100) : 0,
    currentStreak,
    bestStreak,
    averageGuesses: wins.length ? Math.round((wins.reduce((s, r) => s + r.attempts, 0) / wins.length) * 10) / 10 : 0,
    distribution,
    weekDays,
    weekCompleted: weekDays.filter((d) => d.done).length,
  };
}
