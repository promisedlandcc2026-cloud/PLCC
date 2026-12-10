/**
 * Word of Faith — PLCC's daily Bible word puzzle (page: /community/word-of-faith).
 * resource=word-of-faith&action=…
 *
 *   GET  me      → this member's finished games (so progress follows them across devices)
 *   POST result  → save a finished game { dateKey, level, guesses }. The server re-checks every
 *                  guess against that level's answer (and the hard rules on Apostle/Prophet);
 *                  the client never sends a score.
 *   GET  board   → this week's church leaderboard by points (Seed 1 · Disciple 2 · Apostle 3 ·
 *                  Prophet 4 per word solved on the day), Monday–Sunday
 *
 * Days follow each player's own clock: the client sends its time-zone offset (tzOffset / tz).
 *
 * Table: supabase/migrations/word_of_faith.sql. Until it is run, the game still works on
 * each device and these calls answer 503 with a clear message.
 */
import { getSupabaseAdmin, requireAuth } from './auth.js';
// Levels: Apostle unlocks after 3 Disciple wins, Prophet after 3 Apostle wins (checked on POST result).
import { hardModeProblem, isAcceptedWord, outcomeOf } from '../../lib/wordOfFaith/logic.js';
import { loadWords } from '../../lib/wordOfFaith/words.js';
import {
  WOF_LAUNCH_DATE,
  WOF_MAX_ATTEMPTS,
  addDays,
  cleanTzOffset,
  daysBetween,
  levelInfo,
  weekStart,
  wofDateKey,
  wofPuzzleForDate,
} from '../../lib/wordOfFaith/puzzles.js';

const NOT_READY = 'Word of Faith is not set up on the server yet. Run supabase/migrations/word_of_faith.sql in Supabase.';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function fail(res: any, status: number, code: string, error: string) {
  return res.status(status).json({ ok: false, code, error });
}
function isMissingSchema(err: any): boolean {
  return /does not exist|Could not find the (function|table)|schema cache/i.test(String(err?.message || err || ''));
}
function dbFail(res: any, err: any) {
  if (isMissingSchema(err)) return fail(res, 503, 'wof_unavailable', NOT_READY);
  console.error('[word-of-faith]', err?.message || err);
  return fail(res, 500, 'wof_error', 'Something went wrong. Please try again.');
}

/** "GRACE RUKUNDO" → "Grace R." — first name and initial only on a church-wide board. */
export function boardName(full: string): { name: string; initials: string } {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if (!parts.length) return { name: 'PLCC member', initials: 'P' };
  const first = cap(parts[0]);
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  return {
    name: last ? `${first} ${last.charAt(0).toUpperCase()}.` : first,
    initials: `${first.charAt(0)}${last.charAt(0)}`.toUpperCase(),
  };
}

/** Consecutive on-time wins ending today or yesterday. */
export function streakFrom(winDays: string[], today: string): number {
  const set = new Set(winDays);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) {
    n += 1;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export async function handleWordOfFaith(req: any, res: any) {
  res.setHeader?.('Cache-Control', 'no-store');
  const supabase = getSupabaseAdmin();
  if (!supabase) return fail(res, 503, 'unavailable', 'Service unavailable');
  const auth = await requireAuth(req, res, supabase);
  if (!auth?.user) return;
  const userId = auth.user.id;
  const role = String(auth.role || '').toUpperCase();
  const action = String(req.query?.action || req.body?.action || '').toLowerCase();
  const method = String(req.method || 'GET').toUpperCase();
  // The player's own calendar day (their device's time zone; Uganda if none was sent).
  const rawBody = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body || '{}'); } catch { return {}; } })() : req.body || {};
  const tz = cleanTzOffset(req.query?.tz ?? rawBody.tzOffset) ?? -180;
  const today = wofDateKey(new Date(), tz);

  if (role === 'KIOSK') return fail(res, 403, 'not_authorized', 'Sign in with your own account to play.');

  try {
    if (method === 'GET' && action === 'me') {
      const { data, error } = await supabase
        .from('word_of_faith_results')
        .select('puzzle_date, puzzle, level, guesses, late')
        .eq('user_id', userId)
        .order('puzzle_date', { ascending: false })
        .limit(400);
      if (error) return dbFail(res, error);
      return res.status(200).json({
        ok: true,
        today,
        results: (data || []).map((r: any) => ({
          dateKey: String(r.puzzle_date),
          puzzle: r.puzzle || 'daily',
          level: r.level || 'disciple',
          guesses: r.guesses || [],
          late: r.late === true,
        })),
      });
    }

    if (method === 'POST' && action === 'result') {
      const body = rawBody;
      const dateKey = String(body.dateKey || '');
      if (!DATE_RE.test(dateKey) || daysBetween(WOF_LAUNCH_DATE, dateKey) < 0 || daysBetween(dateKey, today) < 0) {
        return fail(res, 400, 'invalid_date', 'That puzzle is not available.');
      }
      const info = levelInfo(String(body.level || 'disciple'));
      const puzzle = wofPuzzleForDate(dateKey, info.id);
      await loadWords(puzzle.length);
      const guesses: string[] = Array.isArray(body.guesses) ? body.guesses.map((g: unknown) => String(g || '').toUpperCase()) : [];
      if (!guesses.length || guesses.length > WOF_MAX_ATTEMPTS || !guesses.every((g) => isAcceptedWord(g, puzzle.word))) {
        return fail(res, 400, 'invalid_guesses', 'Those guesses could not be checked.');
      }
      // Nothing after the winning guess.
      const winAt = guesses.findIndex((g) => g === puzzle.word);
      if (winAt !== -1 && winAt !== guesses.length - 1) return fail(res, 400, 'invalid_guesses', 'Those guesses could not be checked.');
      if (info.hardRules && guesses.some((g, i) => hardModeProblem(g, guesses.slice(0, i), puzzle.word))) {
        return fail(res, 400, 'invalid_guesses', 'Those guesses break the hard rules for this level.');
      }
      const outcome = outcomeOf(guesses, puzzle.word);
      if (outcome === 'playing') return fail(res, 400, 'not_finished', 'Finish the puzzle first.');

      // Locked levels: Apostle needs 3 Disciple wins, Prophet needs 3 Apostle wins (or already played it).
      if (info.unlock) {
        const [{ count: wins, error: e1 }, { count: played, error: e2 }] = await Promise.all([
          supabase.from('word_of_faith_results').select('user_id', { count: 'exact', head: true })
            .eq('user_id', userId).eq('level', info.unlock.from).eq('won', true),
          supabase.from('word_of_faith_results').select('user_id', { count: 'exact', head: true })
            .eq('user_id', userId).eq('puzzle', info.group),
        ]);
        if (e1 || e2) return dbFail(res, e1 || e2);
        if ((wins || 0) < info.unlock.count && !(played || 0)) {
          return fail(res, 403, 'locked', `Solve ${info.unlock.count} ${levelInfo(info.unlock.from).name} words to unlock ${info.name}.`);
        }
      }

      const row = {
        user_id: userId,
        puzzle_date: dateKey,
        puzzle_number: puzzle.number,
        puzzle: info.group,
        level: info.id,
        guesses,
        attempts: guesses.length,
        won: outcome === 'won',
        late: dateKey !== today,
      };
      // First finish wins: replaying from another device never overwrites the real result.
      const { error } = await supabase
        .from('word_of_faith_results')
        .upsert(row, { onConflict: 'user_id,puzzle_date,puzzle', ignoreDuplicates: true });
      if (error) return dbFail(res, error);
      return res.status(200).json({ ok: true, won: row.won, attempts: row.attempts, late: row.late });
    }

    if (method === 'GET' && action === 'board') {
      const monday = weekStart(today);
      const { data: week, error } = await supabase
        .from('word_of_faith_results')
        .select('user_id, puzzle_date, level, attempts, won, late')
        .gte('puzzle_date', monday)
        .lte('puzzle_date', today)
        .eq('late', false)
        .limit(20000);
      if (error) return dbFail(res, error);

      const agg = new Map<string, { solved: number; points: number; guesses: number }>();
      const solvedToday = new Set<string>();
      for (const r of week || []) {
        if (!r.won) continue;
        const a = agg.get(r.user_id) || { solved: 0, points: 0, guesses: 0 };
        a.solved += 1;
        a.points += levelInfo(r.level || 'disciple').points;
        a.guesses += Number(r.attempts) || 0;
        if (String(r.puzzle_date) === today) solvedToday.add(r.user_id);
        agg.set(r.user_id, a);
      }
      const todaySolvers = solvedToday.size;
      const ranked = [...agg.entries()]
        .map(([id, a]) => ({ id, solved: a.solved, points: a.points, averageGuesses: Math.round((a.guesses / a.solved) * 10) / 10 }))
        .sort((x, y) => y.points - x.points || y.solved - x.solved || x.averageGuesses - y.averageGuesses);

      const top = ranked.slice(0, 25);
      const myIndex = ranked.findIndex((r) => r.id === userId);
      const ids = [...new Set([...top.map((r) => r.id), ...(myIndex >= 0 ? [userId] : [])])];

      const names = new Map<string, string>();
      const streaks = new Map<string, number>();
      if (ids.length) {
        const [{ data: users }, { data: recent }] = await Promise.all([
          supabase.from('users').select('id, name').in('id', ids),
          supabase
            .from('word_of_faith_results')
            .select('user_id, puzzle_date')
            .in('user_id', ids)
            .eq('won', true)
            .eq('late', false)
            .gte('puzzle_date', addDays(today, -120)),
        ]);
        for (const u of users || []) names.set(String(u.id), String(u.name || ''));
        const days = new Map<string, string[]>();
        for (const r of recent || []) days.set(r.user_id, [...new Set([...(days.get(r.user_id) || []), String(r.puzzle_date)])]);
        for (const id of ids) streaks.set(id, streakFrom(days.get(id) || [], today));
      }

      const toRow = (r: { id: string; solved: number; points: number; averageGuesses: number }, rank: number) => ({
        rank,
        ...boardName(names.get(r.id) || ''),
        solved: r.solved,
        points: r.points,
        averageGuesses: r.averageGuesses,
        streak: streaks.get(r.id) || 0,
        mine: r.id === userId,
      });

      return res.status(200).json({
        ok: true,
        weekStart: monday,
        rows: top.map((r, i) => toRow(r, i + 1)),
        mine: myIndex >= 0 ? toRow(ranked[myIndex], myIndex + 1) : null,
        players: ranked.length,
        todaySolvers,
      });
    }

    return fail(res, 400, 'invalid_action', 'Unknown action.');
  } catch (err) {
    return dbFail(res, err);
  }
}
