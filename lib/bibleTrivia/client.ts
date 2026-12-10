/**
 * Who Knows the Bible Better? — this device's settings and saved verses, plus the server API.
 * Rounds are saved on the server (one PLCC ONE sign-in); a round played offline is kept here
 * and sent when the member is back online.
 */
import { authedFetch } from '../authedFetch';
import type { SessionSummary } from './engine';
import { deviceTzOffset } from '../wordOfFaith/puzzles';
import type { TriviaAnswer, TriviaRoundResult } from './types';

export interface TriviaPrefs {
  timerSec: number;
  sound: boolean;
  roundSize: number;
  difficulty: 0 | 1 | 2 | 3;
  seenIntro: boolean;
}

export interface SavedVerse {
  questionId: string;
  reference: string;
  text: string;
  savedAt: number;
}

export interface PendingRound {
  mode: 'solo' | 'daily' | 'challenge';
  category: string;
  difficulty: number;
  timerSec: number;
  questionIds: string[];
  answers: TriviaAnswer[];
  challengeCode?: string;
}

export interface TriviaLocal {
  prefs: TriviaPrefs;
  saved: SavedVerse[];
  pending: PendingRound[];
}

const DEFAULTS: TriviaPrefs = { timerSec: 20, sound: true, roundSize: 10, difficulty: 0, seenIntro: false };
const key = (userId: string | null) => `plcc.bibleTrivia.v1.${userId || 'guest'}`;

export function loadLocal(userId: string | null): TriviaLocal {
  try {
    const p = JSON.parse(localStorage.getItem(key(userId)) || '{}');
    return {
      prefs: { ...DEFAULTS, ...(p.prefs || {}) },
      saved: Array.isArray(p.saved) ? p.saved : [],
      pending: Array.isArray(p.pending) ? p.pending : [],
    };
  } catch {
    return { prefs: { ...DEFAULTS }, saved: [], pending: [] };
  }
}

export function storeLocal(userId: string | null, local: TriviaLocal) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(local));
  } catch {
    /* storage full / private mode */
  }
}

const API = '/api/vault?resource=bible-trivia';

/** ok → data is set; otherwise error/status explain why (status 0 = offline). */
export interface ApiResult<T> {
  ok: boolean;
  data: T;
  status: number;
  error: string;
  code?: string;
}

async function call<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const r = await authedFetch(`${API}${path}`, init);
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.ok) return { ok: false, data: null as unknown as T, status: r.status, error: d?.error || 'Something went wrong. Please try again.', code: d?.code };
    return { ok: true, data: d as T, status: r.status, error: '' };
  } catch {
    return { ok: false, data: null as unknown as T, status: 0, error: 'You appear to be offline.' };
  }
}

export const fetchMe = () => call<{ sessions: SessionSummary[]; today: string }>('&action=me');

export const postRound = (round: PendingRound) =>
  call<{ session: SessionSummary; result: TriviaRoundResult }>('&action=session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...round, tzOffset: deviceTzOffset() }),
  });

export const makeChallenge = (sessionId: string) =>
  call<{ code: string }>('&action=challenge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId }),
  });

export interface ChallengeInfo {
  challenge: { code: string; category: string; difficulty: number; timerSec: number; questionIds: string[]; creator: string; mine: boolean };
  results: { rank: number; name: string; initials: string; score: number; correct: number; total: number; durationMs: number; mine: boolean; creator: boolean }[];
  played: boolean;
}
export const fetchChallenge = (code: string) => call<ChallengeInfo>(`&action=challenge&code=${encodeURIComponent(code)}`);

export interface TriviaBoard {
  period: 'week' | 'all';
  weekStart: string;
  rows: { rank: number; name: string; initials: string; score: number; rounds: number; accuracy: number; mine: boolean }[];
  mine: TriviaBoard['rows'][number] | null;
  players: number;
}
export const fetchBoard = (period: 'week' | 'all') => call<TriviaBoard>(`&action=board&period=${period}&tz=${deviceTzOffset()}`);
