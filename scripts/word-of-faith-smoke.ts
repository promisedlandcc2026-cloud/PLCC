/**
 * Word of Faith smoke test: npx tsx scripts/word-of-faith-smoke.ts
 * Rules, calendar, stats and the server handler (with a fake Supabase).
 */
import assert from 'node:assert/strict';
import { computeStats, unlockState, evaluateGuess, hardModeProblem, isAcceptedWord, keyboardStates, outcomeOf, shareText } from '../lib/wordOfFaith/logic';
import {
  WOF_APOSTLE_CALENDAR,
  WOF_CALENDAR,
  WOF_PROPHET_CALENDAR,
  gameKey,
  levelInfo,
  cleanTzOffset,
  msUntilNextPuzzle,
  parseGameKey,
  weekStart,
  wofDateKey,
  wofPuzzleForDate,
  wofPuzzleNumber,
} from '../lib/wordOfFaith/puzzles';
import { allowedWords, loadWords } from '../lib/wordOfFaith/words';
import { boardName, streakFrom } from '../api/_utils/wordOfFaithHandler';

async function main() {
await Promise.all([loadWords(5), loadWords(6), loadWords(7)]);
let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed += 1;
  console.log('✓', name);
};

t('duplicate letters follow the standard rules', () => {
  assert.deepEqual(evaluateGuess('GRACE', 'GRACE'), ['correct', 'correct', 'correct', 'correct', 'correct']);
  assert.deepEqual(evaluateGuess('FAITH', 'LIGHT'), ['absent', 'absent', 'present', 'present', 'present']);
  // EERIE vs PEACE: only one E is green, the extra E's are absent
  assert.deepEqual(evaluateGuess('EERIE', 'PEACE'), ['absent', 'correct', 'absent', 'absent', 'correct']);
  assert.deepEqual(evaluateGuess('SPEED', 'ABIDE'), ['absent', 'absent', 'present', 'absent', 'present']);
});

t('keyboard keeps the best colour per letter', () => {
  const k = keyboardStates(['GRACE', 'FAITH'], 'LIGHT');
  assert.equal(k.G, 'present');
  assert.equal(k.T, 'present');
  assert.equal(k.R, 'absent');
});

t('word list accepts real words and every answer, rejects junk', () => {
  assert.ok(allowedWords(5)!.size > 8000 && allowedWords(6)!.size >= 8000 && allowedWords(7)!.size >= 8000);
  for (const p of WOF_CALENDAR) {
    assert.equal(p.word.length, 5, p.word);
    assert.ok(isAcceptedWord(p.word, p.word));
  }
  for (const w of ['HOUSE', 'GRACE', 'MERCY', 'PSALM', 'TRUTH', 'WATER']) assert.ok(isAcceptedWord(w, 'LIGHT'), w);
  assert.ok(!isAcceptedWord('XQZRT', 'LIGHT'));
  assert.ok(!isAcceptedWord('ABC', 'LIGHT'));
});

t('calendar: No. 1 is LIGHT on 10 Dec 2026, Christmas and New Year words line up', () => {
  assert.equal(new Set(WOF_CALENDAR.map((p) => p.word)).size, WOF_CALENDAR.length, 'no repeated words');
  const first = wofPuzzleForDate('2026-12-10');
  assert.equal(first.number, 1);
  assert.equal(first.word, 'LIGHT');
  assert.equal(first.reference, 'Psalm 119:105');
  assert.equal(wofPuzzleForDate('2026-12-25').word, 'ANGEL');
  assert.equal(wofPuzzleForDate('2027-01-01').word, 'RENEW');
  assert.equal(wofPuzzleNumber('2027-01-01'), 23);
  // wraps around after the calendar runs out
  const wrap = wofPuzzleForDate(new Date(Date.parse('2026-12-10T00:00:00Z') + WOF_CALENDAR.length * 864e5).toISOString().slice(0, 10));
  assert.equal(wrap.word, 'LIGHT');
  assert.equal(wrap.number, WOF_CALENDAR.length + 1);
  for (const p of WOF_CALENDAR) assert.ok(!p.clue.toUpperCase().includes(p.word), `clue gives away ${p.word}`);
});

t('the day follows each player’s own clock (local midnight)', () => {
  const at = new Date('2026-12-10T22:30:00Z'); // 5:30 pm New York, 1:30 am Kampala
  assert.equal(wofDateKey(at, 300), '2026-12-10', 'New York (UTC-5) is still Thursday');
  assert.equal(wofDateKey(at, -180), '2026-12-11', 'Kampala (UTC+3) is already Friday');
  assert.equal(wofDateKey(at, 0), '2026-12-10');
  assert.equal(msUntilNextPuzzle(new Date('2026-12-11T04:59:00Z'), 300), 60_000, 'one minute to New York midnight');
  assert.equal(msUntilNextPuzzle(new Date('2026-12-09T20:59:00Z'), -180), 60_000, 'one minute to Kampala midnight');
  assert.equal(cleanTzOffset(300), 300);
  assert.equal(cleanTzOffset(-840), -840);
  assert.equal(cleanTzOffset(9999), null);
  assert.equal(cleanTzOffset('abc'), null);
  assert.equal(weekStart('2026-12-10'), '2026-12-07'); // Thursday → Monday
});

t('hard mode keeps greens and golds', () => {
  assert.equal(hardModeProblem('FAITH', ['GRACE'], 'GLORY'), '1st letter must be G');
  assert.equal(hardModeProblem('GHOST', ['GRACE'], 'GLORY'), 'Guess must contain R');
  assert.equal(hardModeProblem('GRIND', ['GRACE'], 'GLORY'), null);
});

t('outcome and share text', () => {
  const p = wofPuzzleForDate('2026-12-10');
  assert.equal(outcomeOf(['GRACE'], p.word), 'playing');
  assert.equal(outcomeOf(['GRACE', 'LIGHT'], p.word), 'won');
  assert.equal(outcomeOf(['GRACE', 'FAITH', 'PEACE', 'MERCY', 'TRUTH', 'ABIDE'], p.word), 'lost');
  const s = shareText(p, ['GRACE', 'LIGHT']);
  assert.ok(s.startsWith('PLCC Word of Faith No. 001 · Disciple · 2/6'));
  assert.ok(s.includes('🟩🟩🟩🟩🟩'));
  assert.ok(!s.includes('LIGHT'), 'share never spoils the word');
});

t('stats: streaks, late games, weekly goal', () => {
  const st = computeStats(
    [
      { dateKey: '2026-12-10', won: true, attempts: 3 },
      { dateKey: '2026-12-11', won: true, attempts: 4 },
      { dateKey: '2026-12-12', won: false, attempts: 6 },
      { dateKey: '2026-12-13', won: true, attempts: 2, late: true },
      { dateKey: '2026-12-14', won: true, attempts: 5 },
      { dateKey: '2026-12-15', won: true, attempts: 1 },
    ],
    '2026-12-16',
  );
  assert.equal(st.played, 6);
  assert.equal(st.won, 5);
  assert.equal(st.currentStreak, 2); // 14th + 15th, still showing before today is played
  assert.equal(st.bestStreak, 2);
  assert.deepEqual(st.distribution, [1, 1, 1, 1, 1, 0]);
  assert.equal(st.weekCompleted, 2); // week of Mon 14 Dec
  assert.equal(st.weekDays[2].isToday, true);
});

t('server helpers: board names and streaks', () => {
  assert.deepEqual(boardName('GRACE RUKUNDO'), { name: 'Grace R.', initials: 'GR' });
  assert.deepEqual(boardName('Hiire Kennedy Joshua'), { name: 'Hiire J.', initials: 'HJ' });
  assert.deepEqual(boardName(''), { name: 'PLCC member', initials: 'P' });
  assert.equal(streakFrom(['2026-12-12', '2026-12-13', '2026-12-14'], '2026-12-15'), 3);
  assert.equal(streakFrom(['2026-12-12', '2026-12-14'], '2026-12-14'), 1);
  assert.equal(streakFrom([], '2026-12-14'), 0);
});

t('levels: Seed/Disciple share the daily word; Apostle 6 and Prophet 7 letters', () => {
  const d = '2026-12-10';
  assert.equal(wofPuzzleForDate(d, 'seed').word, 'LIGHT');
  assert.equal(wofPuzzleForDate(d, 'disciple').word, 'LIGHT');
  assert.equal(wofPuzzleForDate(d, 'apostle').word, 'PRAISE');
  assert.equal(wofPuzzleForDate(d, 'prophet').word, 'KINGDOM');
  assert.equal(wofPuzzleForDate('2026-12-25', 'apostle').word, 'MANGER');
  assert.equal(wofPuzzleForDate('2026-12-25', 'prophet').word, 'HIGHEST');
  assert.equal(wofPuzzleForDate('2027-01-01', 'apostle').word, 'SPRING');
  assert.equal(wofPuzzleForDate('2027-01-01', 'prophet').word, 'CALLING');
  for (const [cal, n] of [[WOF_APOSTLE_CALENDAR, 6], [WOF_PROPHET_CALENDAR, 7]] as const) {
    assert.equal(new Set(cal.map((p) => p.word)).size, cal.length);
    for (const p of cal) {
      assert.equal(p.word.length, n, p.word);
      assert.ok(!p.clue.toUpperCase().includes(p.word), `clue gives away ${p.word}`);
    }
  }
  assert.equal(levelInfo('prophet').hardRules, true);
  assert.equal(levelInfo('nonsense').id, 'disciple');
  assert.equal(gameKey(d, 'daily'), d);
  assert.deepEqual(parseGameKey(gameKey(d, 'prophet')), { dateKey: d, group: 'prophet' });
  // 7-letter scoring and hard rules
  assert.deepEqual(evaluateGuess('KINGDOM', 'KINGDOM'), Array(7).fill('correct'));
  assert.ok(isAcceptedWord('HISTORY', 'KINGDOM'));
  assert.ok(!isAcceptedWord('HOUSE', 'KINGDOM'));
  assert.equal(hardModeProblem('HISTORY', ['KINSHIP'], 'KINGDOM'), '1st letter must be K');
});

t('weekly points use level values', () => {
  const st = computeStats(
    [
      { dateKey: '2026-12-14', won: true, attempts: 3, group: 'daily', level: 'seed' },
      { dateKey: '2026-12-14', won: true, attempts: 5, group: 'prophet', level: 'prophet' },
      { dateKey: '2026-12-15', won: true, attempts: 4, group: 'apostle', level: 'apostle', late: true },
    ],
    '2026-12-15',
    'daily',
  );
  assert.equal(st.weekPoints, 5); // seed 1 + prophet 4; late games score nothing
  assert.equal(st.played, 1); // daily only
  assert.equal(st.weekCompleted, 2);
});

t('levels unlock: 3 Disciple wins open Apostle, 3 Apostle wins open Prophet', () => {
  const win = (d: string, level: any, group: any = 'daily') => ({ dateKey: d, won: true, attempts: 3, level, group });
  assert.equal(unlockState('seed', []).unlocked, true);
  assert.equal(unlockState('disciple', []).unlocked, true);
  assert.deepEqual(unlockState('apostle', []), { unlocked: false, have: 0, need: 3, from: 'disciple' });
  const r1 = [win('2026-12-10', 'disciple'), win('2026-12-11', 'seed'), win('2026-12-12', 'disciple')];
  assert.equal(unlockState('apostle', r1).have, 2); // Seed wins don't count
  assert.equal(unlockState('apostle', r1).unlocked, false);
  const r2 = [...r1, win('2026-12-13', 'disciple')];
  assert.equal(unlockState('apostle', r2).unlocked, true);
  assert.equal(unlockState('prophet', r2).unlocked, false);
  const r3 = [...r2, ...['14', '15', '16'].map((d) => win(`2026-12-${d}`, 'apostle', 'apostle'))];
  assert.equal(unlockState('prophet', r3).unlocked, true);
  assert.equal(unlockState('prophet', [], true).unlocked, true); // already played keeps it
});

console.log(`\nWord of Faith smoke: ${passed} checks passed`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
