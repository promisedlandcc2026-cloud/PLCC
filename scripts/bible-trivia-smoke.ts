/**
 * Who Knows the Bible Better? smoke test: npx tsx scripts/bible-trivia-smoke.ts
 */
import assert from 'node:assert/strict';
import {
  DAILY_QUESTION_COUNT,
  TRIVIA_QUESTIONS,
  dailyQuestionIds,
  difficultyUnlocked,
  earnedBadges,
  profileStats,
  questionById,
  questionsFor,
  scoreRound,
  searchQuestions,
  selectQuestionIds,
} from '../lib/bibleTrivia/engine';
import { DAILY_VERSES } from '../lib/bibleTrivia/dailyVerses';

let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed += 1;
  console.log('✓', name);
};

t('question bank: 120 unique questions, 30 per category, answers among options', () => {
  assert.equal(TRIVIA_QUESTIONS.length, 120);
  assert.equal(new Set(TRIVIA_QUESTIONS.map((q) => q.id)).size, 120);
  for (const c of ['Old Testament', 'New Testament', 'Psalms', 'Parables']) {
    assert.equal(TRIVIA_QUESTIONS.filter((q) => q.category === c).length, 30, c);
  }
  for (const q of TRIVIA_QUESTIONS) {
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options).size, 4, `duplicate options in ${q.id}`);
    assert.ok(q.options.includes(q.correctAnswer), `answer missing in ${q.id}`);
    assert.ok(q.verseText.length > 10 && q.kjvReference.length > 3, q.id);
    assert.ok([1, 2, 3].includes(q.difficulty), q.id);
  }
  assert.equal(new Set(TRIVIA_QUESTIONS.map((q) => q.question)).size, 120, 'no repeated questions');
});

t('daily challenge: 5 questions, same for everyone, changes by day', () => {
  const a = dailyQuestionIds('2026-12-10');
  assert.equal(a.length, DAILY_QUESTION_COUNT);
  assert.deepEqual(a, dailyQuestionIds('2026-12-10'));
  assert.notDeepEqual(a, dailyQuestionIds('2026-12-11'));
  assert.ok(DAILY_VERSES.length >= 10);
  // same option order for everyone with the same seed
  assert.deepEqual(questionsFor(a, 'daily-2026-12-10').map((q) => q.options), questionsFor(a, 'daily-2026-12-10').map((q) => q.options));
});

t('category selection respects category, size and difficulty', () => {
  const ids = selectQuestionIds('Psalms', 10, 0, 'seed');
  assert.equal(ids.length, 10);
  assert.ok(ids.every((id) => questionById(id)!.category === 'Psalms'));
  const easy = selectQuestionIds('Mixed', 5, 1, 'seed2');
  assert.ok(easy.every((id) => questionById(id)!.difficulty === 1));
  assert.equal(selectQuestionIds('Old Testament', 15, 0).length, 15);
});

t('scoring: server-side re-score, streak and time bonus, power-ups once each', () => {
  const ids = ['ot-01', 'ot-02', 'ot-03'];
  const right = ids.map((id) => ({ questionId: id, selected: questionById(id)!.correctAnswer, timeMs: 3000 }));
  const r = scoreRound(ids, right, 20);
  assert.ok(!('error' in r));
  if ('error' in r) return;
  assert.equal(r.correct, 3);
  assert.equal(r.bestStreak, 3);
  assert.ok(r.score > 300);
  // a wrong answer scores 0 and breaks the streak
  const mixed = scoreRound(ids, [right[0], { ...right[1], selected: 'Cedar of Lebanon' }, right[2]], 20);
  if ('error' in mixed) throw new Error(mixed.error);
  assert.equal(mixed.correct, 2);
  assert.equal(mixed.bestStreak, 1);
  assert.equal(mixed.answers[1].points, 0);
  // double points doubles that answer
  const dbl = scoreRound(ids, [{ ...right[0], power: 'double' }, right[1], right[2]], 20);
  if ('error' in dbl) throw new Error(dbl.error);
  assert.equal(dbl.answers[0].points, r.answers[0].points * 2);
  // can't use a power-up twice, can't fake impossibly fast answers, can't skip questions
  assert.ok('error' in scoreRound(ids, right.map((a) => ({ ...a, power: 'double' as const })), 20));
  const instant = scoreRound(ids, right.map((a) => ({ ...a, timeMs: 1 })), 20);
  if ('error' in instant) throw new Error(instant.error);
  assert.ok(instant.answers.every((a) => a.timeMs >= 600));
  assert.ok('error' in scoreRound(ids, right.slice(0, 2), 20));
  assert.ok('error' in scoreRound(ids, [right[1], right[0], right[2]], 20));
});

t('levels unlock: Medium after 15 correct, Hard after 40', () => {
  assert.equal(difficultyUnlocked(0, 0), true);
  assert.equal(difficultyUnlocked(1, 0), true);
  assert.equal(difficultyUnlocked(2, 14), false);
  assert.equal(difficultyUnlocked(2, 15), true);
  assert.equal(difficultyUnlocked(3, 39), false);
  assert.equal(difficultyUnlocked(3, 40), true);
});

t('profile: daily streak, accuracy and badges', () => {
  const s = (dayKey: string, mode: 'daily' | 'solo', correct: number, total: number, category = 'Daily Challenge', score = 500, bestStreak = 3) =>
    ({ mode, category, score, correct, total, bestStreak, durationMs: 1000, dayKey, createdAt: '' });
  const st = profileStats([s('2026-12-12', 'daily', 5, 5), s('2026-12-13', 'daily', 4, 5), s('2026-12-13', 'solo', 9, 10, 'Psalms', 2000, 6)], '2026-12-14');
  assert.equal(st.dailyStreak, 2);
  assert.equal(st.correct, 18);
  assert.equal(st.categoryBest.Psalms, 90);
  const ids = earnedBadges(st).map((b) => b.id);
  for (const b of ['first_witness', 'fivefold_streak', 'psalmist_harp', 'daily_lamp', 'berean_scholar']) assert.ok(ids.includes(b), b);
  assert.ok(!ids.includes('ot_sage'));
});

t('study search finds by name, reference and verse words', () => {
  assert.ok(searchQuestions('david').length >= 2);
  assert.ok(searchQuestions('Psalm 23').length >= 1);
  assert.equal(searchQuestions('a').length, 0);
});

console.log(`\nBible trivia smoke: ${passed} checks passed`);
