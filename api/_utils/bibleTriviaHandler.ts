/**
 * Who Knows the Bible Better? — PLCC Bible trivia (page: /community/games/bible-trivia).
 * resource=bible-trivia&action=…   (signed in with the one PLCC ONE sign-in)
 *
 *   GET  me         → this member's rounds (stats, streaks and badges are worked out from them)
 *   POST session    → save a finished round { mode, category, difficulty, timerSec, questionIds, answers, challengeCode? }
 *                     The server re-scores every answer from the question bank; the client never sends a score.
 *                     Daily Challenge: today's questions only, once per member per day (the player's own
 *                     calendar day; the client sends its time-zone offset).
 *   POST challenge  → turn one of your finished rounds into a challenge link { sessionId }
 *   GET  challenge  → a challenge's questions and everyone's results { code }
 *   GET  board      → church leaderboard { period: week | all } (first name + initial only)
 *
 * Tables: supabase/migrations/bible_trivia.sql.
 */
import { getSupabaseAdmin, requireAuth } from './auth.js';
import { boardName } from './wordOfFaithHandler.js';
import {
  DIFFICULTY_NAMES,
  DIFFICULTY_UNLOCK,
  TIMER_CHOICES,
  difficultyUnlocked,
  TRIVIA_CATEGORIES,
  dailyQuestionIds,
  questionById,
  scoreRound,
  triviaDateKey,
} from '../../lib/bibleTrivia/engine.js';
import { cleanTzOffset, weekStart } from '../../lib/wordOfFaith/puzzles.js';

const NOT_READY = 'Bible trivia is not set up on the server yet. Run supabase/migrations/bible_trivia.sql in Supabase.';
const CODE_RE = /^[A-Z0-9]{6}$/;
const MAX_ROUNDS_PER_HOUR = 40;

function fail(res: any, status: number, code: string, error: string) {
  return res.status(status).json({ ok: false, code, error });
}
function isMissingSchema(err: any): boolean {
  return /does not exist|Could not find the (function|table)|schema cache/i.test(String(err?.message || err || ''));
}
function dbFail(res: any, err: any) {
  if (isMissingSchema(err)) return fail(res, 503, 'trivia_unavailable', NOT_READY);
  console.error('[bible-trivia]', err?.message || err);
  return fail(res, 500, 'trivia_error', 'Something went wrong. Please try again.');
}
function newCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function summary(r: any) {
  return {
    id: String(r.id),
    mode: r.mode,
    category: r.category,
    score: Number(r.score) || 0,
    correct: Number(r.correct) || 0,
    total: Number(r.total) || 0,
    bestStreak: Number(r.best_streak) || 0,
    durationMs: Number(r.duration_ms) || 0,
    dayKey: String(r.day_key),
    createdAt: String(r.created_at),
    challengeCode: r.challenge_code || null,
  };
}

export async function handleBibleTrivia(req: any, res: any) {
  res.setHeader?.('Cache-Control', 'no-store');
  const supabase = getSupabaseAdmin();
  if (!supabase) return fail(res, 503, 'unavailable', 'Service unavailable');
  const auth = await requireAuth(req, res, supabase);
  if (!auth?.user) return;
  const userId = auth.user.id;
  const role = String(auth.role || '').toUpperCase();
  const action = String(req.query?.action || req.body?.action || '').toLowerCase();
  const method = String(req.method || 'GET').toUpperCase();
  if (role === 'KIOSK') return fail(res, 403, 'not_authorized', 'Sign in with your own account to play.');
  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body || '{}'); } catch { return {}; } })() : req.body || {};
  // The player's own calendar day (their device's time zone; Uganda if none was sent).
  const tz = cleanTzOffset(req.query?.tz ?? body.tzOffset) ?? -180;
  const today = triviaDateKey(new Date(), tz);

  try {
    // ---- my rounds -------------------------------------------------------------------
    if (method === 'GET' && action === 'me') {
      const { data, error } = await supabase
        .from('trivia_sessions')
        .select('id, mode, category, score, correct, total, best_streak, duration_ms, day_key, created_at, challenge_code')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) return dbFail(res, error);
      return res.status(200).json({ ok: true, today, sessions: (data || []).map(summary) });
    }

    // ---- save a round ----------------------------------------------------------------
    if (method === 'POST' && action === 'session') {
      const mode = String(body.mode || '');
      if (!['solo', 'daily', 'challenge'].includes(mode)) return fail(res, 400, 'invalid_mode', 'Unknown game mode.');
      const timerSec = Number(body.timerSec) || 0;
      if (!(TIMER_CHOICES as readonly number[]).includes(timerSec)) return fail(res, 400, 'invalid_timer', 'Unknown timer setting.');
      const questionIds: string[] = Array.isArray(body.questionIds) ? body.questionIds.map(String) : [];
      if (questionIds.length < 3 || questionIds.length > 15 || new Set(questionIds).size !== questionIds.length || !questionIds.every((id) => questionById(id))) {
        return fail(res, 400, 'invalid_questions', 'Those questions could not be checked.');
      }
      let category = TRIVIA_CATEGORIES.includes(body.category) ? String(body.category) : 'Mixed';
      let difficulty = [0, 1, 2, 3].includes(Number(body.difficulty)) ? Number(body.difficulty) : 0;
      let challengeCode: string | null = null;

      if (mode === 'daily') {
        if (!sameIds(questionIds, dailyQuestionIds(today))) return fail(res, 400, 'not_today', 'That Daily Challenge has ended. Try today’s.');
        category = 'Daily Challenge';
        difficulty = 0;
      }
      if (mode === 'challenge') {
        challengeCode = String(body.challengeCode || '').toUpperCase();
        if (!CODE_RE.test(challengeCode)) return fail(res, 400, 'invalid_code', 'That challenge link is not valid.');
        const { data: ch, error } = await supabase.from('trivia_challenges').select('*').eq('code', challengeCode).maybeSingle();
        if (error) return dbFail(res, error);
        if (!ch) return fail(res, 404, 'not_found', 'That challenge was not found.');
        if (!sameIds(questionIds, ch.question_ids || [])) return fail(res, 400, 'invalid_questions', 'Those questions do not match the challenge.');
        const { count } = await supabase.from('trivia_sessions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('challenge_code', challengeCode);
        if ((count || 0) > 0) return fail(res, 409, 'already_played', 'You have already played this challenge.');
        category = ch.category;
        difficulty = ch.difficulty;
      }

      // Medium and Hard are earned (15 / 40 correct answers). Accepting a friend's challenge is always allowed.
      if (mode === 'solo' && (difficulty === 2 || difficulty === 3)) {
        const { data: mine, error } = await supabase.from('trivia_sessions').select('correct').eq('user_id', userId).limit(5000);
        if (error) return dbFail(res, error);
        const correctSoFar = (mine || []).reduce((n: number, r: any) => n + (Number(r.correct) || 0), 0);
        if (!difficultyUnlocked(difficulty, correctSoFar)) {
          return fail(res, 403, 'locked', `${DIFFICULTY_NAMES[difficulty as 2 | 3]} unlocks after ${DIFFICULTY_UNLOCK[difficulty as 2 | 3]} correct answers. You have ${correctSoFar}.`);
        }
      }

      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count: recent } = await supabase.from('trivia_sessions').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since);
      if ((recent || 0) >= MAX_ROUNDS_PER_HOUR) return fail(res, 429, 'slow_down', 'That is a lot of rounds! Take a short break and try again soon.');

      const scored = scoreRound(questionIds, Array.isArray(body.answers) ? body.answers : [], timerSec);
      if ('error' in scored) return fail(res, 400, 'invalid_answers', scored.error);

      const row = {
        user_id: userId,
        mode,
        category,
        difficulty,
        timer_sec: timerSec,
        question_ids: questionIds,
        answers: scored.answers,
        score: scored.score,
        correct: scored.correct,
        total: scored.total,
        best_streak: scored.bestStreak,
        duration_ms: scored.durationMs,
        day_key: today,
        challenge_code: challengeCode,
      };
      const { data, error } = await supabase.from('trivia_sessions').insert(row).select('id, mode, category, score, correct, total, best_streak, duration_ms, day_key, created_at, challenge_code').single();
      if (error) {
        if (/duplicate key|unique/i.test(String(error.message))) return fail(res, 409, 'already_played', 'You have already played today’s Daily Challenge. A new one comes at midnight.');
        return dbFail(res, error);
      }
      return res.status(200).json({ ok: true, session: summary(data), result: scored });
    }

    // ---- make a challenge from a finished round -----------------------------------------
    if (method === 'POST' && action === 'challenge') {
      const sessionId = String(body.sessionId || '');
      const { data: s, error } = await supabase.from('trivia_sessions').select('*').eq('id', sessionId).eq('user_id', userId).maybeSingle();
      if (error) return dbFail(res, error);
      if (!s) return fail(res, 404, 'not_found', 'Finish a round first, then challenge a friend.');
      if (s.challenge_code) return res.status(200).json({ ok: true, code: s.challenge_code });
      let code = '';
      for (let i = 0; i < 5 && !code; i++) {
        const c = newCode();
        const ins = await supabase.from('trivia_challenges').insert({
          code: c,
          creator_id: userId,
          category: s.category,
          difficulty: s.difficulty,
          timer_sec: s.timer_sec,
          question_ids: s.question_ids,
        });
        if (!ins.error) code = c;
        else if (!/duplicate key|unique/i.test(String(ins.error.message))) return dbFail(res, ins.error);
      }
      if (!code) return fail(res, 500, 'trivia_error', 'Could not make a challenge link. Please try again.');
      await supabase.from('trivia_sessions').update({ challenge_code: code }).eq('id', s.id);
      return res.status(200).json({ ok: true, code });
    }

    if (method === 'GET' && action === 'challenge') {
      const code = String(req.query?.code || '').toUpperCase();
      if (!CODE_RE.test(code)) return fail(res, 400, 'invalid_code', 'That challenge link is not valid.');
      const { data: ch, error } = await supabase.from('trivia_challenges').select('*').eq('code', code).maybeSingle();
      if (error) return dbFail(res, error);
      if (!ch) return fail(res, 404, 'not_found', 'That challenge was not found.');
      const { data: rounds, error: e2 } = await supabase
        .from('trivia_sessions')
        .select('user_id, score, correct, total, duration_ms, created_at')
        .eq('challenge_code', code)
        .order('score', { ascending: false })
        .limit(100);
      if (e2) return dbFail(res, e2);
      const ids = [...new Set([ch.creator_id, ...(rounds || []).map((r: any) => r.user_id)])];
      const { data: users } = await supabase.from('users').select('id, name').in('id', ids);
      const names = new Map((users || []).map((u: any) => [String(u.id), String(u.name || '')]));
      return res.status(200).json({
        ok: true,
        challenge: {
          code,
          category: ch.category,
          difficulty: ch.difficulty,
          timerSec: ch.timer_sec,
          questionIds: ch.question_ids,
          creator: boardName(names.get(String(ch.creator_id)) || '').name,
          mine: String(ch.creator_id) === userId,
        },
        results: (rounds || []).map((r: any, i: number) => ({
          rank: i + 1,
          ...boardName(names.get(String(r.user_id)) || ''),
          score: r.score,
          correct: r.correct,
          total: r.total,
          durationMs: r.duration_ms,
          mine: String(r.user_id) === userId,
          creator: String(r.user_id) === String(ch.creator_id),
        })),
        played: (rounds || []).some((r: any) => String(r.user_id) === userId),
      });
    }

    // ---- leaderboard -----------------------------------------------------------------
    if (method === 'GET' && action === 'board') {
      const period = String(req.query?.period || 'week') === 'all' ? 'all' : 'week';
      let q = supabase.from('trivia_sessions').select('user_id, score, correct, total').limit(50000);
      if (period === 'week') q = q.gte('day_key', weekStart(today));
      const { data, error } = await q;
      if (error) return dbFail(res, error);
      const agg = new Map<string, { score: number; rounds: number; correct: number; total: number }>();
      for (const r of data || []) {
        const a = agg.get(r.user_id) || { score: 0, rounds: 0, correct: 0, total: 0 };
        a.score += Number(r.score) || 0;
        a.rounds += 1;
        a.correct += Number(r.correct) || 0;
        a.total += Number(r.total) || 0;
        agg.set(r.user_id, a);
      }
      const ranked = [...agg.entries()].map(([id, a]) => ({ id, ...a })).sort((x, y) => y.score - x.score || y.correct - x.correct);
      const top = ranked.slice(0, 25);
      const myIndex = ranked.findIndex((r) => r.id === userId);
      const ids = [...new Set([...top.map((r) => r.id), ...(myIndex >= 0 ? [userId] : [])])];
      const { data: users } = ids.length ? await supabase.from('users').select('id, name').in('id', ids) : { data: [] as any[] };
      const names = new Map((users || []).map((u: any) => [String(u.id), String(u.name || '')]));
      const toRow = (r: (typeof ranked)[number], rank: number) => ({
        rank,
        ...boardName(names.get(r.id) || ''),
        score: r.score,
        rounds: r.rounds,
        accuracy: r.total ? Math.round((r.correct / r.total) * 100) : 0,
        mine: r.id === userId,
      });
      return res.status(200).json({
        ok: true,
        period,
        weekStart: weekStart(today),
        rows: top.map((r, i) => toRow(r, i + 1)),
        mine: myIndex >= 0 ? toRow(ranked[myIndex], myIndex + 1) : null,
        players: ranked.length,
      });
    }

    return fail(res, 400, 'invalid_action', 'Unknown action.');
  } catch (err) {
    return dbFail(res, err);
  }
}
