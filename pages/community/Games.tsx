/**
 * PLCC ONE → Games: one place for the church's Bible games (Quick Actions "Games").
 */
import React, { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Flame, Gamepad2, Lock, Sparkles } from 'lucide-react';
import { useNav } from '../../lib/NavContext';
import { loadSaved, resultsFrom } from '../../lib/wordOfFaith/storage';
import { computeStats, outcomeOf } from '../../lib/wordOfFaith/logic';
import { wofDateKey, wofPuzzleForDate } from '../../lib/wordOfFaith/puzzles';
import { loadLocal } from '../../lib/bibleTrivia/client';
import { WofStyles } from '../../components/wordOfFaith/Board';
import { preloadGames } from '../../lib/gamePages';

const CARD = 'rounded-3xl border border-[#E6DCC6] bg-[#FFFDF8] shadow-[0_14px_36px_-20px_rgba(22,37,31,0.45)]';

const GamesPage: React.FC = () => {
  const { userId } = useNav();
  const today = wofDateKey();

  const wof = useMemo(() => {
    const saved = loadSaved(userId);
    const stats = computeStats(resultsFrom(saved), today);
    const g = saved.games[today];
    const status = g?.guesses.length ? outcomeOf(g.guesses, wofPuzzleForDate(today).word) : 'none';
    return { streak: stats.currentStreak, status };
  }, [userId, today]);

  const trivia = useMemo(() => loadLocal(userId), [userId]);

  // Download the games now so Play opens straight away (and a stale build reloads early).
  useEffect(() => { preloadGames(); }, []);

  return (
    <div className="min-h-full bg-[#F6F1E6] font-inter text-[#16251f]">
      <WofStyles />
      <div className="mx-auto w-full max-w-[1100px] px-3 pb-12 pt-4 sm:px-6 sm:pt-6 lg:px-8">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1d4a35] via-[#1d372c] to-[#16251f] px-6 py-8 text-white sm:px-10 sm:py-10">
          <img src="/word-of-faith/bible-art.webp" alt="" width={400} height={447} className="absolute inset-y-0 right-0 hidden h-full w-[38%] object-cover opacity-70 sm:block" />
          <div className="absolute inset-y-0 right-0 hidden w-[50%] bg-gradient-to-r from-[#1d372c] to-transparent sm:block" aria-hidden="true" />
          <div className="relative">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.28em] text-[#E8D8B2]">
              <Gamepad2 className="h-4 w-4" /> PLCC Games
            </p>
            <h1 className="font-fraunces mt-2 text-4xl font-bold leading-tight sm:text-5xl">
              Play, learn, <span className="text-[#E4C98F]">grow</span>
            </h1>
            <p className="mt-2 max-w-lg text-sm text-white/85 sm:text-base">
              Bible games for the whole PLCC family. Learn Scripture as you play, keep your streak, and see how you rank on the church leaderboards.
            </p>
          </div>
        </section>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <GameCard
            image="/word-of-faith/banner-sm.webp"
            title="Word of Faith"
            tagline="Guess the daily Bible word in six tries. The verse unlocks when you solve it."
            chips={['Daily word', '4 levels', 'Leaderboard']}
            status={
              wof.status === 'won' ? (
                <span className="inline-flex items-center gap-1.5 text-[#1f4a36]"><Check className="h-4 w-4" /> Solved today</span>
              ) : wof.status === 'lost' ? (
                <span className="text-[#5b665f]">Played today · new word at midnight</span>
              ) : wof.status === 'playing' ? (
                <span className="text-[#9a6f1f]">In progress, keep going!</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#9a6f1f]"><Sparkles className="h-4 w-4" /> Today’s word is ready</span>
              )
            }
            streak={wof.streak}
            to="/community/word-of-faith"
          />
          <GameCard
            image="/bible-trivia/daily-hero.webp"
            title="Who Knows the Bible Better?"
            tagline="KJV Bible trivia: a Daily Challenge, four categories, and challenges with friends."
            chips={['120 questions', 'Earn levels', 'Challenge friends']}
            status={
              <span className="inline-flex items-center gap-1.5 text-[#9a6f1f]"><Sparkles className="h-4 w-4" /> Daily Challenge: 5 new questions</span>
            }
            note={trivia.pending.length ? `${trivia.pending.length} round${trivia.pending.length > 1 ? 's' : ''} waiting to sync` : undefined}
            to="/community/games/bible-trivia"
          />
        </div>

        <section className={`${CARD} mt-5 flex items-center gap-4 p-5`}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F1EADB] text-[#9a6f1f]">
            <Lock className="h-5 w-5" />
          </span>
          <div>
            <p className="font-fraunces text-lg font-semibold text-[#16251f]">More games coming</p>
            <p className="text-sm text-[#5b665f]">Harder levels unlock as you play. Keep playing to work your way up!</p>
          </div>
        </section>
      </div>
    </div>
  );
};

const GameCard: React.FC<{
  image: string;
  title: string;
  tagline: string;
  chips: string[];
  status: React.ReactNode;
  streak?: number;
  note?: string;
  to: string;
}> = ({ image, title, tagline, chips, status, streak, note, to }) => (
  <article className={`${CARD} group flex flex-col overflow-hidden`}>
    <Link to={to} className="relative block aspect-[16/7] overflow-hidden bg-[#1d372c]" aria-label={`Play ${title}`}>
      <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
      {streak ? (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#16251f]/85 px-2.5 py-1 text-xs font-bold text-[#F3E3BC]">
          <Flame className="h-3.5 w-3.5 text-[#E4B04A]" fill="#E4B04A" /> {streak} day streak
        </span>
      ) : null}
    </Link>
    <div className="flex flex-1 flex-col p-5">
      <h2 className="font-fraunces text-2xl font-semibold text-[#16251f]">{title}</h2>
      <p className="mt-1 text-sm text-[#3f4a43]">{tagline}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <span key={c} className="rounded-full bg-[#F1EADB] px-2.5 py-1 text-[11px] font-semibold text-[#1d372c]">{c}</span>
        ))}
      </div>
      <div className="mt-4 text-sm font-semibold">{status}</div>
      {note && <p className="mt-1 text-xs text-[#6b746d]">{note}</p>}
      <Link to={to} className="relative z-10 mt-5 inline-flex min-h-12 touch-manipulation items-center justify-center gap-2 rounded-2xl bg-[#1d372c] px-5 py-3 font-semibold text-white transition hover:bg-[#16251f] active:scale-[0.98]">
        Play now <ChevronRight className="h-5 w-5" />
      </Link>
    </div>
  </article>
);

export default GamesPage;
