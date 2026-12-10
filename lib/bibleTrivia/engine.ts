/**
 * Who Knows the Bible Better? — rules shared by the page, the server and the smoke test.
 * Same day boundary as Word of Faith: each player's own midnight. Everyone on the same
 * calendar date gets the same Daily Challenge.
 */
import { BADGE_DEFINITIONS, type BadgeDefinition } from './badges';
import { DAILY_VERSES, type DailyVerseEntry } from './dailyVerses';
import { BASE_QUESTIONS } from './questionsBase';
import { MORE_QUESTIONS } from './questionsMore';
import type { PowerUp, ScoredAnswer, TriviaAnswer, TriviaCategory, TriviaQuestion, TriviaRoundResult } from './types';
import { addDays, wofDateKey } from '../wordOfFaith/puzzles';

export const TRIVIA_QUESTIONS: TriviaQuestion[] = [...BASE_QUESTIONS, ...MORE_QUESTIONS];
export const TRIVIA_CATEGORIES: TriviaCategory[] = ['Old Testament', 'New Testament', 'Psalms', 'Parables'];
export const DAILY_QUESTION_COUNT = 5;
export const ROUND_SIZES = [5, 10, 15] as const;
export const TIMER_CHOICES = [0, 15, 20, 30] as const; // 0 = no timer
export const MIN_ANSWER_MS = 600;

/**
 * Levels are earned: Easy and Any are open to everyone; Medium opens after 15 correct
 * answers and Hard after 40 (counted across Daily, category and challenge rounds; study
 * rounds don't count). The server checks this too.
 */
export const DIFFICULTY_UNLOCK: Record<1 | 2 | 3, number> = { 1: 0, 2: 15, 3: 40 };
export const DIFFICULTY_NAMES: Record<0 | 1 | 2 | 3, string> = { 0: 'Any', 1: 'Easy', 2: 'Medium', 3: 'Hard' };

export function difficultyUnlocked(difficulty: number, correctAnswers: number): boolean {
  if (difficulty !== 2 && difficulty !== 3) return true;
  return correctAnswers >= DIFFICULTY_UNLOCK[difficulty];
}

const BY_ID = new Map(TRIVIA_QUESTIONS.map((q) => [q.id, q]));
export const questionById = (id: string) => BY_ID.get(id);

export const triviaDateKey = (at: Date = new Date(), tzOffset: number = at.getTimezoneOffset()) => wofDateKey(at, tzOffset);

export function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const copy = [...items];
  let seed = hashString(seedStr) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Same options order for everyone given the same seed (daily and challenges). */
export function withShuffledOptions(q: TriviaQuestion, seed: string): TriviaQuestion {
  return { ...q, options: seededShuffle([...q.options], `${seed}-${q.id}`) as TriviaQuestion['options'] };
}

export function dailyVerse(dateKey = triviaDateKey()): DailyVerseEntry {
  return DAILY_VERSES[hashString(dateKey) % DAILY_VERSES.length];
}

/** Daily Challenge: 5 questions, mostly from the day's verse category, one easy one first. */
export function dailyQuestionIds(dateKey = triviaDateKey()): string[] {
  const verse = dailyVerse(dateKey);
  const inCat = seededShuffle(TRIVIA_QUESTIONS.filter((q) => q.category === verse.category), `daily-cat-${dateKey}`).slice(0, 3);
  const others = seededShuffle(TRIVIA_QUESTIONS.filter((q) => q.category !== verse.category), `daily-other-${dateKey}`).slice(0, 2);
  return [...inCat, ...others].sort((a, b) => a.difficulty - b.difficulty).map((q) => q.id);
}

export function selectQuestionIds(category: TriviaCategory | 'Mixed', count: number, difficulty: 0 | 1 | 2 | 3, seed?: string): string[] {
  let pool = category === 'Mixed' ? [...TRIVIA_QUESTIONS] : TRIVIA_QUESTIONS.filter((q) => q.category === category);
  if (difficulty) {
    const only = pool.filter((q) => q.difficulty === difficulty);
    if (only.length >= Math.min(count, 5)) pool = only;
  }
  const ordered = seed ? seededShuffle(pool, seed) : [...pool].sort(() => Math.random() - 0.5);
  return ordered.slice(0, Math.min(count, ordered.length)).map((q) => q.id);
}

export function questionsFor(ids: string[], seed: string): TriviaQuestion[] {
  return ids.map((id) => BY_ID.get(id)).filter((q): q is TriviaQuestion => !!q).map((q) => withShuffledOptions(q, seed));
}

/** Case/space-insensitive keyword search across questions, references and verses (study mode). */
export function searchQuestions(term: string): TriviaQuestion[] {
  const t = term.trim().toLowerCase();
  if (t.length < 2) return [];
  return TRIVIA_QUESTIONS.filter((q) =>
    [q.question, q.kjvReference, q.verseText, q.correctAnswer].some((s) => s.toLowerCase().includes(t)),
  );
}

// ---- scoring --------------------------------------------------------------------------

export function questionPoints(p: { correct: boolean; difficulty: 1 | 2 | 3; streakAfter: number; timeMs: number; double: boolean; timerSec: number }): number {
  if (!p.correct) return 0;
  const base = p.difficulty === 1 ? 100 : p.difficulty === 2 ? 150 : 200;
  const streakBonus = Math.min(Math.max(p.streakAfter - 1, 0), 5) * 25;
  const t = Math.max(MIN_ANSWER_MS, p.timeMs);
  const timeBonus = p.timerSec > 0
    ? Math.round((Math.max(0, p.timerSec * 1000 - Math.min(t, p.timerSec * 1000)) / (p.timerSec * 1000)) * 75)
    : Math.max(0, Math.round((15000 - Math.min(t, 15000)) / 300));
  return (base + streakBonus + timeBonus) * (p.double ? 2 : 1);
}

/**
 * Scores a finished round from the raw answers. The server runs this too, so a score can't
 * be sent in directly. Each power-up counts at most once per round.
 */
export function scoreRound(questionIds: string[], answers: TriviaAnswer[], timerSec: number): TriviaRoundResult | { error: string } {
  if (!questionIds.length || answers.length !== questionIds.length) return { error: 'Answers do not match the questions.' };
  const used = new Set<PowerUp>();
  let streak = 0;
  let best = 0;
  let score = 0;
  let correctCount = 0;
  let durationMs = 0;
  const scored: ScoredAnswer[] = [];
  for (let i = 0; i < questionIds.length; i++) {
    const q = BY_ID.get(questionIds[i]);
    const a = answers[i];
    if (!q || !a || a.questionId !== q.id) return { error: 'Answers do not match the questions.' };
    const power = a.power || null;
    if (power) {
      if (used.has(power)) return { error: 'Each power-up can be used once per round.' };
      used.add(power);
    }
    const limit = timerSec > 0 ? timerSec * 1000 : 120000;
    const timeMs = Math.min(limit, Math.max(MIN_ANSWER_MS, Math.round(Number(a.timeMs) || 0)));
    const correct = !!a.selected && a.selected === q.correctAnswer;
    streak = correct ? streak + 1 : 0;
    best = Math.max(best, streak);
    const points = questionPoints({ correct, difficulty: q.difficulty, streakAfter: streak, timeMs, double: power === 'double', timerSec });
    score += points;
    if (correct) correctCount += 1;
    durationMs += timeMs;
    scored.push({ questionId: q.id, selected: a.selected || '', timeMs, power, correct, points });
  }
  return { score, correct: correctCount, total: questionIds.length, bestStreak: best, durationMs, answers: scored };
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
}

// ---- profile, streaks and badges --------------------------------------------------------

export interface SessionSummary {
  id?: string;
  mode: 'solo' | 'daily' | 'challenge';
  category: string;
  score: number;
  correct: number;
  total: number;
  bestStreak: number;
  durationMs: number;
  dayKey: string;
  createdAt: string;
}

export interface TriviaProfileStats {
  totalScore: number;
  gamesPlayed: number;
  answered: number;
  correct: number;
  accuracy: number;
  bestStreak: number;
  dailyStreak: number;
  dailyDoneToday: boolean;
  dailyCompleted: number;
  categoryBest: Record<string, number>; // best accuracy % per category
}

export function profileStats(sessions: SessionSummary[], todayKey = triviaDateKey()): TriviaProfileStats {
  const categoryBest: Record<string, number> = {};
  let totalScore = 0, answered = 0, correct = 0, bestStreak = 0;
  const dailyDays = new Set<string>();
  for (const s of sessions) {
    totalScore += s.score;
    answered += s.total;
    correct += s.correct;
    bestStreak = Math.max(bestStreak, s.bestStreak);
    if (s.mode === 'daily') dailyDays.add(s.dayKey);
    if (s.total >= 5) {
      const pct = Math.round((s.correct / s.total) * 100);
      categoryBest[s.category] = Math.max(categoryBest[s.category] || 0, pct);
    }
  }
  let dailyStreak = 0;
  let cursor = dailyDays.has(todayKey) ? todayKey : addDays(todayKey, -1);
  while (dailyDays.has(cursor)) {
    dailyStreak += 1;
    cursor = addDays(cursor, -1);
  }
  return {
    totalScore,
    gamesPlayed: sessions.length,
    answered,
    correct,
    accuracy: answered ? Math.round((correct / answered) * 100) : 0,
    bestStreak,
    dailyStreak,
    dailyDoneToday: dailyDays.has(todayKey),
    dailyCompleted: dailyDays.size,
    categoryBest,
  };
}

export function earnedBadges(stats: TriviaProfileStats): BadgeDefinition[] {
  const has: Record<string, boolean> = {
    first_witness: stats.gamesPlayed >= 1,
    fivefold_streak: stats.bestStreak >= 5,
    ot_sage: (stats.categoryBest['Old Testament'] || 0) >= 80,
    gospel_chronicler: (stats.categoryBest['New Testament'] || 0) >= 80,
    psalmist_harp: (stats.categoryBest['Psalms'] || 0) >= 80,
    parable_keeper: (stats.categoryBest['Parables'] || 0) >= 80,
    daily_lamp: stats.dailyCompleted > 0,
    berean_scholar: stats.totalScore >= 2500,
  };
  return BADGE_DEFINITIONS.filter((b) => has[b.id]);
}

export { BADGE_DEFINITIONS };
