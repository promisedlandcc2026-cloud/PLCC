/**
 * Who Knows the Bible Better? — PLCC Bible trivia (PLCC ONE → Games → /community/games/bible-trivia).
 *
 * Signed in with the one PLCC ONE sign-in. Rounds are scored again on the server and feed the
 * church leaderboard; a round finished offline is kept on the phone and sent later.
 * Modes: Daily Challenge (same 5 questions for the whole church), category rounds, friend
 * challenges (share a link to the same questions) and study rounds (not counted).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useNav } from '../../lib/NavContext';
import {
  DIFFICULTY_NAMES,
  dailyQuestionIds,
  dailyVerse,
  difficultyUnlocked,
  earnedBadges,
  profileStats,
  questionsFor,
  scoreRound,
  selectQuestionIds,
  triviaDateKey,
  type SessionSummary,
} from '../../lib/bibleTrivia/engine';
import {
  fetchBoard,
  fetchChallenge,
  fetchMe,
  loadLocal,
  makeChallenge,
  postRound,
  storeLocal,
  type ChallengeInfo,
  type PendingRound,
  type TriviaBoard,
  type TriviaLocal,
} from '../../lib/bibleTrivia/client';
import type { TriviaAnswer, TriviaCategory, TriviaQuestion, TriviaRoundResult } from '../../lib/bibleTrivia/types';
import type { BadgeDefinition } from '../../lib/bibleTrivia/badges';
import { WofStyles } from '../../components/wordOfFaith/Board';
import { CelebrationConfetti } from '../../components/wordOfFaith/Confetti';
import { Modal } from '../../components/wordOfFaith/Modals';
import {
  BoardScreen,
  HomeScreen,
  PlayScreen,
  ProgressScreen,
  ResultsScreen,
  StudySearch,
  TriviaHero,
  type TriviaTab,
} from '../../components/bibleTrivia/TriviaUI';

interface Round {
  mode: 'solo' | 'daily' | 'challenge' | 'practice';
  label: string;
  category: string;
  difficulty: number;
  timerSec: number;
  questionIds: string[];
  seed: string;
  challengeCode?: string;
}

type SaveState = 'saving' | 'saved' | 'offline' | 'error' | 'practice';

const pendingToSummary = (p: PendingRound, r: TriviaRoundResult, dayKey: string): SessionSummary => ({
  mode: p.mode,
  category: p.mode === 'daily' ? 'Daily Challenge' : p.category,
  score: r.score,
  correct: r.correct,
  total: r.total,
  bestStreak: r.bestStreak,
  durationMs: r.durationMs,
  dayKey,
  createdAt: new Date().toISOString(),
});

const BibleTriviaPage: React.FC = () => {
  const { userId } = useNav();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [local, setLocal] = useState<TriviaLocal>(() => loadLocal(userId));
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loadingMe, setLoadingMe] = useState(true);
  const [tab, setTab] = useState<TriviaTab>('play');
  const [view, setView] = useState<'home' | 'playing' | 'results'>('home');
  const [round, setRound] = useState<Round | null>(null);
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [result, setResult] = useState<TriviaRoundResult | null>(null);
  const [save, setSave] = useState<SaveState>('saving');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [newBadges, setNewBadges] = useState<BadgeDefinition[]>([]);
  const [challenge, setChallenge] = useState<ChallengeInfo | null>(null);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [myChallengeCode, setMyChallengeCode] = useState<string | null>(null);
  const [makingChallenge, setMakingChallenge] = useState(false);
  const [period, setPeriod] = useState<'week' | 'all'>('week');
  const [board, setBoard] = useState<TriviaBoard | { error: string } | null>(null);
  const [modal, setModal] = useState<'help' | 'study' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confetti, setConfetti] = useState(0);
  const toastTimer = useRef<number | null>(null);
  const today = triviaDateKey();

  const say = useCallback((text: string, ms = 3000) => {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  useEffect(() => setLocal(loadLocal(userId)), [userId]);
  useEffect(() => storeLocal(userId, local), [userId, local]);
  const localRef = useRef(local);
  localRef.current = local;

  // Rounds kept offline count straight away; they move to the server when we reconnect.
  const pendingSummaries = useMemo(
    () =>
      local.pending.flatMap((p) => {
        const r = scoreRound(p.questionIds, p.answers, p.timerSec);
        return 'error' in r ? [] : [pendingToSummary(p, r, today)];
      }),
    [local.pending, today],
  );
  const allSessions = useMemo(() => [...pendingSummaries, ...sessions], [pendingSummaries, sessions]);
  const stats = useMemo(() => profileStats(allSessions, today), [allSessions, today]);
  const badges = useMemo(() => earnedBadges(stats), [stats]);
  const dailyDone = useMemo(() => {
    const d = allSessions.find((s) => s.mode === 'daily' && s.dayKey === today);
    return d ? { score: d.score, correct: d.correct, total: d.total } : null;
  }, [allSessions, today]);
  const savedIds = useMemo(() => new Set(local.saved.map((v) => v.questionId)), [local.saved]);

  // ---- load my rounds + send any offline ones -------------------------------------------
  const refreshMe = useCallback(async () => {
    const pending = localRef.current.pending;
    if (pending.length) {
      const keep: PendingRound[] = [];
      for (const p of pending) {
        const r = await postRound(p);
        if (!r.ok && r.status === 0) keep.push(p); // still offline
      }
      setLocal((l) => ({ ...l, pending: keep }));
    }
    const me = await fetchMe();
    if (me.ok) setSessions(me.data.sessions);
    setLoadingMe(false);
  }, []);
  useEffect(() => {
    if (userId) void refreshMe();
  }, [userId, refreshMe]);

  // First visit: how to play.
  useEffect(() => {
    if (!local.prefs.seenIntro) {
      setModal('help');
      setLocal((l) => ({ ...l, prefs: { ...l.prefs, seenIntro: true } }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Challenge link: #/community/games/bible-trivia?c=CODE
  const code = (params.get('c') || '').toUpperCase();
  useEffect(() => {
    if (!code) {
      setChallenge(null);
      return;
    }
    setChallengeError(null);
    void fetchChallenge(code).then((r) => {
      if (r.ok) setChallenge(r.data);
      else setChallengeError(r.error);
    });
  }, [code]);

  // ---- leaderboard -------------------------------------------------------------------
  useEffect(() => {
    if (tab !== 'board') return;
    setBoard(null);
    void fetchBoard(period).then((r) => setBoard(r.ok ? r.data : { error: r.error }));
  }, [tab, period]);

  // ---- starting rounds ---------------------------------------------------------------
  const start = useCallback((r: Round) => {
    setRound(r);
    setQuestions(questionsFor(r.questionIds, r.seed));
    setResult(null);
    setSessionId(null);
    setMyChallengeCode(r.challengeCode || null);
    setNewBadges([]);
    setTab('play');
    setView('playing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const difficulty = difficultyUnlocked(local.prefs.difficulty, stats.correct) ? local.prefs.difficulty : 0;

  const startCategory = (category: TriviaCategory | 'Mixed') => {
    const seed = `solo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    start({
      mode: 'solo',
      label: `${category}${difficulty ? ` · ${DIFFICULTY_NAMES[difficulty]}` : ''}`,
      category,
      difficulty,
      timerSec: local.prefs.timerSec,
      questionIds: selectQuestionIds(category, local.prefs.roundSize, difficulty, seed),
      seed,
    });
  };

  const startDaily = () => {
    if (dailyDone) return say('You have played today’s Daily Challenge. A new one comes at midnight.');
    start({ mode: 'daily', label: `Daily Challenge · ${dailyVerse(today).reference}`, category: 'Daily Challenge', difficulty: 0, timerSec: 20, questionIds: dailyQuestionIds(today), seed: `daily-${today}` });
  };

  const startChallenge = () => {
    if (!challenge) return;
    if (challenge.played || challenge.challenge.mine) {
      setRound({ mode: 'challenge', label: `Challenge · ${challenge.challenge.category}`, category: challenge.challenge.category, difficulty: challenge.challenge.difficulty, timerSec: challenge.challenge.timerSec, questionIds: challenge.challenge.questionIds, seed: `ch-${challenge.challenge.code}`, challengeCode: challenge.challenge.code });
      const mine = challenge.results.find((r) => r.mine);
      setResult(mine ? { score: mine.score, correct: mine.correct, total: mine.total, bestStreak: 0, durationMs: mine.durationMs, answers: [] } : null);
      if (!mine) return say('Play a round first to join this challenge.');
      setSave('saved');
      setMyChallengeCode(challenge.challenge.code);
      setView('results');
      return;
    }
    start({
      mode: 'challenge',
      label: `${challenge.challenge.creator}’s challenge · ${challenge.challenge.category}`,
      category: challenge.challenge.category,
      difficulty: challenge.challenge.difficulty,
      timerSec: challenge.challenge.timerSec,
      questionIds: challenge.challenge.questionIds,
      seed: `ch-${challenge.challenge.code}`,
      challengeCode: challenge.challenge.code,
    });
  };

  const startPractice = (ids: string[], label: string) => {
    setModal(null);
    start({ mode: 'practice', label, category: 'Study', difficulty: 0, timerSec: 0, questionIds: ids, seed: `study-${Date.now()}` });
  };

  // ---- finishing ---------------------------------------------------------------------
  const finish = async (answers: TriviaAnswer[]) => {
    if (!round) return;
    const scored = scoreRound(round.questionIds, answers, round.timerSec);
    if ('error' in scored) {
      say(scored.error);
      setView('home');
      return;
    }
    setResult(scored);
    setView('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (scored.correct / scored.total >= 0.8) setConfetti((n) => n + 1);
    if (round.mode === 'practice') {
      setSave('practice');
      return;
    }
    const before = new Set(badges.map((b) => b.id));
    const payload: PendingRound = {
      mode: round.mode,
      category: round.category,
      difficulty: round.difficulty,
      timerSec: round.timerSec,
      questionIds: round.questionIds,
      answers,
      challengeCode: round.challengeCode,
    };
    const after = earnedBadges(profileStats([pendingToSummary(payload, scored, today), ...allSessions], today));
    setNewBadges(after.filter((b) => !before.has(b.id)));
    setSave('saving');
    setSaveError(null);
    const r = await postRound(payload);
    if (r.ok) {
      setSave('saved');
      setSessionId(r.data.session.id || null);
      setSessions((s) => [r.data.session, ...s]);
      if (round.challengeCode) {
        const c = await fetchChallenge(round.challengeCode);
        if (c.ok) setChallenge(c.data);
      }
    } else if (r.status === 0) {
      setSave('offline');
      setLocal((l) => ({ ...l, pending: [...l.pending, payload] }));
    } else {
      setSave('error');
      setSaveError(r.error);
    }
  };

  const toggleSave = (q: TriviaQuestion) =>
    setLocal((l) =>
      l.saved.some((v) => v.questionId === q.id)
        ? { ...l, saved: l.saved.filter((v) => v.questionId !== q.id) }
        : { ...l, saved: [{ questionId: q.id, reference: q.kjvReference, text: q.verseText, savedAt: Date.now() }, ...l.saved] },
    );

  const shareText = async (text: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(text);
      say('Copied! Paste it in Ka Link, Tribes or WhatsApp.');
    } catch {
      say('Could not copy on this device.');
    }
  };

  const base = `${window.location.origin}/#/community/games/bible-trivia`;
  const shareScore = () => {
    if (!result || !round) return;
    void shareText(
      [
        `📖 PLCC · Who Knows the Bible Better?`,
        `${round.label}: ${result.score.toLocaleString()} points · ${result.correct}/${result.total} correct`,
        myChallengeCode ? `Can you beat me? ${base}?c=${myChallengeCode}` : base,
      ].join('\n'),
    );
  };

  const challengeFriend = async () => {
    if (!result || !round) return;
    let c = myChallengeCode;
    if (!c) {
      if (!sessionId) return say('Your round is still saving. Try again in a moment.');
      setMakingChallenge(true);
      const r = await makeChallenge(sessionId);
      setMakingChallenge(false);
      if (!r.ok) return say(r.error);
      c = r.data.code;
      setMyChallengeCode(c);
    }
    void shareText(`⚔️ I scored ${result.score.toLocaleString()} on ${round.label} in Who Knows the Bible Better? Same questions, can you beat me?\n${base}?c=${c}`);
  };

  const goHome = () => {
    setView('home');
    if (code) setParams({}, { replace: true });
  };

  return (
    <div className="min-h-full bg-[#F6F1E6] font-inter text-[#16251f]">
      <WofStyles />
      <div className="relative mx-auto w-full max-w-[1200px] px-3 pb-12 pt-3 sm:px-6 sm:pt-5 lg:px-8">
        <CelebrationConfetti burstKey={confetti} />
        <button type="button" onClick={() => navigate('/community/games')} className="mb-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold text-[#1d372c] hover:bg-[#EFE7D6]">
          <ChevronLeft className="h-4 w-4" /> All games
        </button>
        <TriviaHero tab={tab} compact={view === 'playing'} onTab={(t) => (view === 'playing' ? say('Finish or quit this round first.') : (setTab(t), t === 'play' && setView(view === 'results' ? 'results' : 'home')))} />

        <div className="mt-5">
          {tab === 'board' && <BoardScreen period={period} data={board} onPeriod={setPeriod} />}
          {tab === 'progress' && (
            <ProgressScreen
              stats={stats}
              badges={badges}
              history={allSessions}
              saved={local.saved}
              loading={loadingMe}
              onRemoveSaved={(id) => setLocal((l) => ({ ...l, saved: l.saved.filter((v) => v.questionId !== id) }))}
            />
          )}
          {tab === 'play' && view === 'home' && (
            <HomeScreen
              verse={dailyVerse(today)}
              dailyDone={dailyDone}
              stats={stats}
              prefs={{ ...local.prefs, difficulty }}
              challenge={challenge}
              challengeError={challengeError}
              onPrefs={(p) => setLocal((l) => ({ ...l, prefs: p }))}
              onDaily={startDaily}
              onCategory={startCategory}
              onChallenge={startChallenge}
              onStudy={() => setModal('study')}
              onHelp={() => setModal('help')}
              onLocked={(m) => say(m, 3500)}
            />
          )}
          {tab === 'play' && view === 'playing' && round && questions.length > 0 && (
            <PlayScreen
              key={round.seed}
              label={round.label}
              questions={questions}
              timerSec={round.timerSec}
              sound={local.prefs.sound}
              saved={savedIds}
              onToggleSave={toggleSave}
              onFinish={finish}
              onQuit={goHome}
            />
          )}
          {tab === 'play' && view === 'results' && round && result && (
            <ResultsScreen
              label={round.label}
              practice={round.mode === 'practice'}
              result={result}
              saving={save}
              saveError={saveError}
              newBadges={save === 'saved' || save === 'offline' ? newBadges : []}
              challengeCode={myChallengeCode}
              challengeBoard={round.challengeCode || myChallengeCode ? challenge : null}
              canChallenge={round.mode !== 'practice' && save === 'saved'}
              makingChallenge={makingChallenge}
              saved={savedIds}
              onToggleSave={toggleSave}
              onChallenge={() => void challengeFriend()}
              onShare={shareScore}
              onAgain={() => (round.mode === 'solo' ? startCategory(round.category as TriviaCategory | 'Mixed') : goHome())}
              onHome={goHome}
            />
          )}
        </div>
      </div>

      {toast && (
        <div aria-live="assertive" className="pointer-events-none fixed inset-x-0 bottom-24 z-[130] flex justify-center px-4 sm:bottom-8">
          <span className="wof-fade-up max-w-md rounded-xl bg-[#16251f] px-4 py-2.5 text-center text-sm font-semibold text-white shadow-lg">{toast}</span>
        </div>
      )}

      <Modal open={modal === 'study'} title="Study by topic" onClose={() => setModal(null)}>
        <StudySearch onPractice={startPractice} />
      </Modal>
      <Modal open={modal === 'help'} title="How to play" onClose={() => setModal(null)}>
        <div className="space-y-3 text-[15px] text-[#3f4a43]">
          <p>Answer Bible questions from the King James Version. After every answer you see the verse, so you learn as you play.</p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li><strong>Daily Challenge:</strong> 5 new questions every day (a new set at your own midnight), the same for everyone on that date. One try a day; keep your daily streak going.</li>
            <li><strong>Categories:</strong> Old Testament, New Testament, Psalms, Parables or Mixed. Choose 5, 10 or 15 questions and a timer.</li>
            <li><strong>Levels:</strong> Easy and Any are open to everyone. Medium unlocks after 15 correct answers, and Hard after 40.</li>
            <li><strong>Points:</strong> 100 / 150 / 200 for easy / medium / hard questions, plus bonuses for answering quickly and for streaks.</li>
            <li><strong>Helps:</strong> once per round you can use 50/50, a verse hint, or double points.</li>
            <li><strong>Challenge a friend:</strong> after a round, share a link so they can play the same questions and compare scores.</li>
            <li><strong>Study by topic:</strong> search a name, book or word and practise those questions (not counted).</li>
          </ul>
          <p className="text-sm">Earn badges as you go, and see how you rank on the church leaderboard.</p>
        </div>
      </Modal>
    </div>
  );
};

export default BibleTriviaPage;
