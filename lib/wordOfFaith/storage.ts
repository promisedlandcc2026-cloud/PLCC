/**
 * Word of Faith — this device's saved games, settings, bookmarks and journal,
 * plus the small server API (results follow the member across devices, and feed
 * the church leaderboard). Everything works offline; the server is best-effort.
 */
import { authedFetch } from '../authedFetch';
import { outcomeOf, type WofResult } from './logic';
import { deviceTzOffset, levelInfo, parseGameKey, wofPuzzleForGroup, type WofGroup, type WofLevel } from './puzzles';

export interface WofGame {
  guesses: string[];
  late?: boolean;
  hard?: boolean;
  /** Level the game was played on (daily word: seed or disciple; set at the first guess). */
  level?: WofLevel;
  /** Seed: position of the free letter, once used. */
  revealed?: number;
  finishedAt?: number;
  synced?: boolean;
}

export interface WofPrefs {
  level: WofLevel;
  sound: boolean;
  hardMode: boolean;
  highContrast: boolean;
  showClue: boolean;
  haptics: boolean;
}

export interface WofJournalEntry {
  text: string;
  updatedAt: number;
}

export interface WofSaved {
  games: Record<string, WofGame>;
  prefs: WofPrefs;
  bookmarks: string[]; // game keys (date, or date:apostle / date:prophet)
  journal: Record<string, WofJournalEntry>;
  seenHowTo: boolean;
}

export const DEFAULT_PREFS: WofPrefs = { level: 'disciple', sound: true, hardMode: false, highContrast: false, showClue: false, haptics: true };

const keyFor = (userId: string | null) => `plcc.wordOfFaith.v1.${userId || 'guest'}`;

export function loadSaved(userId: string | null): WofSaved {
  const empty: WofSaved = { games: {}, prefs: { ...DEFAULT_PREFS }, bookmarks: [], journal: {}, seenHowTo: false };
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return {
      games: parsed.games && typeof parsed.games === 'object' ? parsed.games : {},
      prefs: { ...DEFAULT_PREFS, ...(parsed.prefs || {}) },
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      journal: parsed.journal && typeof parsed.journal === 'object' ? parsed.journal : {},
      seenHowTo: parsed.seenHowTo === true,
    };
  } catch {
    return empty;
  }
}

export function storeSaved(userId: string | null, saved: WofSaved) {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(saved));
  } catch {
    /* private mode / storage full: the game still works for this visit */
  }
}

export function resultsFrom(saved: WofSaved): WofResult[] {
  const out: WofResult[] = [];
  for (const [key, game] of Object.entries(saved.games)) {
    const { dateKey, group } = parseGameKey(key);
    const outcome = outcomeOf(game.guesses, wofPuzzleForGroup(dateKey, group).word);
    if (outcome === 'playing') continue;
    const level: WofLevel = group === 'daily' ? (game.level === 'seed' ? 'seed' : 'disciple') : group;
    out.push({ dateKey, group, level, won: outcome === 'won', attempts: game.guesses.length, late: game.late });
  }
  return out;
}

// ---- server ---------------------------------------------------------------------

const API = '/api/vault?resource=word-of-faith';

export interface ServerResult {
  dateKey: string;
  puzzle: WofGroup;
  level: WofLevel;
  guesses: string[];
  late: boolean;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  initials: string;
  solved: number;
  points: number;
  averageGuesses: number;
  streak: number;
  mine: boolean;
}

export interface LeaderboardData {
  weekStart: string;
  rows: LeaderboardRow[];
  mine: LeaderboardRow | null;
  players: number;
  todaySolvers: number;
}

export async function fetchMyResults(): Promise<ServerResult[] | null> {
  try {
    const r = await authedFetch(`${API}&action=me`);
    if (!r.ok) return null;
    const d = await r.json();
    return Array.isArray(d?.results) ? d.results : null;
  } catch {
    return null;
  }
}

export async function postResult(dateKey: string, level: WofLevel, guesses: string[]): Promise<boolean> {
  try {
    const r = await authedFetch(`${API}&action=result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dateKey, level: levelInfo(level).id, guesses, tzOffset: deviceTzOffset() }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardData | { error: string }> {
  try {
    const r = await authedFetch(`${API}&action=board&tz=${deviceTzOffset()}`);
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.ok) return { error: d?.error || 'The church leaderboard is not available right now.' };
    return d as LeaderboardData;
  } catch {
    return { error: 'You appear to be offline. The leaderboard will load when you reconnect.' };
  }
}
