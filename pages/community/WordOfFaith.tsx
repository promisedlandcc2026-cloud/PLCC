/**
 * Word of Faith — PLCC's daily Bible word puzzle (PLCC ONE → /community/word-of-faith).
 *
 * Same word for the whole church each day (Uganda time). Progress is saved on the device
 * at every guess and finished games go to the server, so streaks follow members across
 * phones and feed the weekly church leaderboard. Scripture unlocks once the word is found.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Bookmark, CalendarDays, Flame, HelpCircle, Lightbulb, Settings as SettingsIcon, Trophy } from 'lucide-react';
import { useNav } from '../../lib/NavContext';
import { BIBLE_URL } from '../../lib/awcOne';
import { computeStats, hardModeProblem, isAcceptedWord, keyboardStates, outcomeOf, shareText } from '../../lib/wordOfFaith/logic';
import { WOF_MAX_ATTEMPTS, WOF_WORD_LENGTH, formatDisplayDate, wofDateKey, wofPuzzleForDate } from '../../lib/wordOfFaith/puzzles';
import {
  fetchLeaderboard,
  fetchMyResults,
  loadSaved,
  postResult,
  resultsFrom,
  storeSaved,
  type LeaderboardData,
  type WofSaved,
} from '../../lib/wordOfFaith/storage';
import { playSoftChime } from '../../lib/wordOfFaith/sound';
import { Board, Keyboard, WofStyles } from '../../components/wordOfFaith/Board';
import { CelebrationConfetti } from '../../components/wordOfFaith/Confetti';
import { ArchiveModal, HowToPlay, LeaderboardModal, ResultBanner, SavedVersesModal, SettingsModal, StatsModal } from '../../components/wordOfFaith/Modals';
import { CARD, Hero, ReflectionCard, ScriptureCard, ShareButton, StreakCard } from '../../components/wordOfFaith/Panels';

type ModalName = 'help' | 'stats' | 'settings' | 'board' | 'archive' | 'saved' | null;

const IconButton: React.FC<{ label: string; onClick: () => void; children: React.ReactNode }> = ({ label, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#C9A35A]/70 text-[#1d372c] transition hover:bg-[#F7EFDB] sm:h-11 sm:w-11"
  >
    {children}
  </button>
);

const Pill: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E6DCC6] bg-white px-3 py-1.5 text-xs font-semibold text-[#1d372c] transition hover:border-[#C9A35A] hover:bg-[#F7EFDB] sm:text-sm"
  >
    {children}
  </button>
);

const WordOfFaithPage: React.FC = () => {
  const { userId } = useNav();
  const [saved, setSaved] = useState<WofSaved>(() => loadSaved(userId));
  const [todayKey, setTodayKey] = useState(() => wofDateKey());
  const [activeKey, setActiveKey] = useState(todayKey);
  const [current, setCurrent] = useState('');
  const [shakeRow, setShakeRow] = useState<number | null>(null);
  const [revealRow, setRevealRow] = useState<number | null>(null);
  const [winRow, setWinRow] = useState<number | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [confetti, setConfetti] = useState(0);
  const [modal, setModal] = useState<ModalName>(null);
  const [board, setBoard] = useState<LeaderboardData | { error: string } | null>(null);
  const [busy, setBusy] = useState(false); // during the flip
  const toastTimer = useRef<number | null>(null);

  // A different member signed in on this device → their own saved games.
  useEffect(() => {
    setSaved(loadSaved(userId));
  }, [userId]);
  useEffect(() => {
    storeSaved(userId, saved);
  }, [userId, saved]);

  // First visit: show how to play once.
  useEffect(() => {
    if (!saved.seenHowTo) {
      setModal('help');
      setSaved((s) => ({ ...s, seenHowTo: true }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // New word at midnight Uganda time, even if the page stays open.
  useEffect(() => {
    const t = window.setInterval(() => {
      const now = wofDateKey();
      setTodayKey((prev) => {
        if (prev !== now) setActiveKey((a) => (a === prev ? now : a));
        return now;
      });
    }, 30_000);
    return () => window.clearInterval(t);
  }, []);

  const puzzle = useMemo(() => wofPuzzleForDate(activeKey), [activeKey]);
  const isToday = activeKey === todayKey;
  const game = saved.games[activeKey] || { guesses: [] };
  const guesses = game.guesses;
  const outcome = outcomeOf(guesses, puzzle.word);
  const finished = outcome !== 'playing';
  const prefs = saved.prefs;
  const stats = useMemo(() => computeStats(resultsFrom(saved), todayKey), [saved, todayKey]);
  const keys = useMemo(() => keyboardStates(guesses, puzzle.word), [guesses, puzzle.word]);

  const say = useCallback((text: string, ms = 2200) => {
    setToast({ id: Date.now(), text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  }, []);
  const buzz = useCallback((pattern: number | number[]) => {
    if (prefs.haptics) navigator.vibrate?.(pattern);
  }, [prefs.haptics]);

  // ---- server sync: bring results from other devices, send any that never made it ----
  const syncing = useRef(false);
  useEffect(() => {
    if (!userId || syncing.current) return;
    syncing.current = true;
    let alive = true;
    (async () => {
      const remote = await fetchMyResults();
      if (!alive) return;
      let pending: [string, string[]][] = [];
      setSaved((s) => {
        const games = { ...s.games };
        if (remote) {
          for (const r of remote) {
            const local = games[r.dateKey];
            const localDone = local && outcomeOf(local.guesses, wofPuzzleForDate(r.dateKey).word) !== 'playing';
            if (!localDone) games[r.dateKey] = { guesses: r.guesses, late: r.late, synced: true, finishedAt: Date.now() };
            else games[r.dateKey] = { ...local, synced: true };
          }
        }
        pending = Object.entries(games)
          .filter(([k, g]) => !g.synced && outcomeOf(g.guesses, wofPuzzleForDate(k).word) !== 'playing')
          .map(([k, g]) => [k, g.guesses]);
        return { ...s, games };
      });
      if (remote) {
        for (const [k, g] of pending) {
          if (await postResult(k, g)) {
            setSaved((s) => (s.games[k] ? { ...s, games: { ...s.games, [k]: { ...s.games[k], synced: true } } } : s));
          }
        }
      }
    })().finally(() => {
      syncing.current = false;
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  // ---- input ---------------------------------------------------------------------
  const onKey = useCallback(
    (letter: string) => {
      if (finished || busy || current.length >= WOF_WORD_LENGTH) return;
      playSoftChime('tap', prefs.sound);
      setCurrent((c) => (c + letter.toUpperCase()).slice(0, WOF_WORD_LENGTH));
    },
    [finished, busy, current.length, prefs.sound],
  );
  const onBackspace = useCallback(() => {
    if (finished || busy || !current) return;
    setCurrent((c) => c.slice(0, -1));
  }, [finished, busy, current]);

  const reject = useCallback(
    (msg: string) => {
      playSoftChime('error', prefs.sound);
      buzz(60);
      setShakeRow(guesses.length);
      window.setTimeout(() => setShakeRow(null), 450);
      say(msg);
    },
    [buzz, guesses.length, prefs.sound, say],
  );

  const onEnter = useCallback(() => {
    if (finished || busy) return;
    if (current.length < WOF_WORD_LENGTH) return reject('Not enough letters');
    if (!isAcceptedWord(current, puzzle.word)) return reject('Not in the word list');
    if (prefs.hardMode) {
      const problem = hardModeProblem(current, guesses, puzzle.word);
      if (problem) return reject(problem);
    }
    const next = [...guesses, current];
    const row = guesses.length;
    const result = outcomeOf(next, puzzle.word);
    const key = activeKey;
    setSaved((s) => ({
      ...s,
      games: {
        ...s.games,
        [key]: {
          guesses: next,
          late: key !== todayKey,
          hard: guesses.length === 0 ? prefs.hardMode : s.games[key]?.hard,
          finishedAt: result !== 'playing' ? Date.now() : undefined,
          synced: false,
        },
      },
    }));
    setCurrent('');
    setRevealRow(row);
    setBusy(true);
    playSoftChime('submit', prefs.sound);
    const revealMs = 160 * 4 + 520;
    window.setTimeout(() => {
      setBusy(false);
      setRevealRow(null);
      if (result === 'won') {
        playSoftChime('win', prefs.sound);
        buzz([40, 60, 40]);
        setWinRow(row);
        setConfetti((n) => n + 1);
        window.setTimeout(() => setWinRow(null), 1400);
        window.setTimeout(() => setModal((m) => m ?? 'stats'), 2200);
      } else if (result === 'lost') {
        say(puzzle.word, 4000);
        window.setTimeout(() => setModal((m) => m ?? 'stats'), 2400);
      }
    }, revealMs);
    if (result !== 'playing') {
      void postResult(key, next).then((ok) => {
        if (ok) setSaved((s) => (s.games[key] ? { ...s, games: { ...s.games, [key]: { ...s.games[key], synced: true } } } : s));
      });
    }
  }, [activeKey, busy, buzz, current, finished, guesses, prefs.hardMode, prefs.sound, puzzle.word, reject, say, todayKey]);

  // Physical keyboard (not while a dialog is open or the journal has focus).
  useEffect(() => {
    if (modal) return;
    const handler = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        onEnter();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        onBackspace();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        onKey(e.key);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [modal, onBackspace, onEnter, onKey]);

  // ---- actions ---------------------------------------------------------------------
  const share = useCallback(async () => {
    const text = shareText(puzzle, guesses, { hardMode: game.hard, url: `${window.location.origin}/#/community/word-of-faith` });
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(text);
      say('Copied! Paste it in Ka Link, Tribes or WhatsApp.', 3000);
    } catch {
      say('Could not copy on this device.');
    }
  }, [game.hard, guesses, puzzle, say]);

  const openBoard = useCallback(() => {
    setModal('board');
    setBoard(null);
    void fetchLeaderboard().then(setBoard);
  }, []);

  const pickArchive = useCallback(
    (key: string) => {
      setActiveKey(key);
      setCurrent('');
      setModal(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const toggleBookmark = useCallback(() => {
    setSaved((s) => {
      const has = s.bookmarks.includes(activeKey);
      say(has ? 'Removed from your saved verses' : 'Saved to My saved verses');
      return { ...s, bookmarks: has ? s.bookmarks.filter((k) => k !== activeKey) : [activeKey, ...s.bookmarks] };
    });
  }, [activeKey, say]);

  const archiveLabel = isToday ? null : formatDisplayDate(activeKey, { month: 'short', day: 'numeric' });
  const hardModeLocked = guesses.length > 0 && !finished;

  const toolbar = (
    <div className="flex items-center gap-2">
      <IconButton label="Statistics" onClick={() => setModal('stats')}><BarChart3 className="h-5 w-5" /></IconButton>
      <IconButton label="How to play" onClick={() => setModal('help')}><HelpCircle className="h-5 w-5" /></IconButton>
      <IconButton label="Settings" onClick={() => setModal('settings')}><SettingsIcon className="h-5 w-5" /></IconButton>
    </div>
  );

  const scripture = (compact: boolean) => (
    <ScriptureCard
      puzzle={puzzle}
      unlocked={finished}
      compact={compact}
      bookmarked={saved.bookmarks.includes(activeKey)}
      onToggleBookmark={toggleBookmark}
      bibleUrl={BIBLE_URL}
    />
  );

  return (
    <div className="min-h-full bg-[#F6F1E6] font-inter text-[#16251f]">
      <WofStyles />
      <div className="mx-auto w-full max-w-[1320px] px-3 pb-10 pt-3 sm:px-6 sm:pt-5 lg:px-8">
        <Hero number={puzzle.number} archiveDate={archiveLabel} onBackToToday={() => pickArchive(todayKey)} />

        <div className="mt-4 grid grid-cols-1 gap-5 sm:mt-6 lg:grid-cols-[280px_minmax(0,1fr)_320px] lg:items-start xl:grid-cols-[300px_minmax(0,1fr)_350px]">
          {/* left: streak + weekly goal (below the game on phones) */}
          <div className="order-3 lg:order-1">
            <StreakCard stats={stats} onOpenStats={() => setModal('stats')} />
          </div>

          {/* centre: the game */}
          <section className={`${CARD} relative order-1 px-3 pb-5 pt-4 sm:px-6 lg:order-2`} aria-label="Today’s puzzle">
            <CelebrationConfetti burstKey={confetti} />
            <div className="flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 font-fraunces text-base font-semibold text-[#16251f] sm:text-lg">
                <CalendarDays className="h-5 w-5 shrink-0 text-[#1d372c]" />
                <span className="truncate sm:hidden">{formatDisplayDate(activeKey, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                <span className="hidden truncate sm:inline">{formatDisplayDate(activeKey)}</span>
              </p>
              <div className="hidden sm:block">{toolbar}</div>
              {/* phones: streak + week progress + help in one row, like the mockup */}
              <div className="flex items-center gap-3 sm:hidden">
                <span className="flex items-center gap-1 text-xs leading-tight">
                  <Flame className="h-5 w-5 text-[#E0A033]" fill="#E0A033" />
                  <span><span className="block text-[10px] text-[#5b665f]">Streak</span><strong>{stats.currentStreak}d</strong></span>
                </span>
                <button type="button" onClick={() => setModal('stats')} className="flex items-center gap-1 text-xs leading-tight" aria-label="Statistics">
                  <BarChart3 className="h-5 w-5 text-[#1d372c]" />
                  <span className="text-left"><span className="block text-[10px] text-[#5b665f]">Week</span><strong>{stats.weekCompleted}/7</strong></span>
                </button>
                <button type="button" onClick={() => setModal('help')} aria-label="How to play" className="text-[#1d372c]"><HelpCircle className="h-6 w-6" /></button>
              </div>
            </div>

            <div className="-mx-3 mt-2 flex items-center gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              <Pill onClick={openBoard}><Trophy className="h-4 w-4 text-[#C9A35A]" /> Leaderboard</Pill>
              <Pill onClick={() => setModal('archive')}><CalendarDays className="h-4 w-4 text-[#C9A35A]" /> Archive</Pill>
              <Pill onClick={() => setModal('saved')}><Bookmark className="h-4 w-4 text-[#C9A35A]" /> Saved verses{saved.bookmarks.length ? ` (${saved.bookmarks.length})` : ''}</Pill>
              <span className="sm:hidden"><Pill onClick={() => setModal('settings')}><SettingsIcon className="h-4 w-4 text-[#C9A35A]" /> Settings</Pill></span>
            </div>

            {(prefs.showClue || (guesses.length >= 4 && !finished)) && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#F7F1E3] px-3 py-2 text-sm text-[#3f4a43]">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A35A]" />
                <span><strong>Clue:</strong> {puzzle.clue}</span>
              </p>
            )}

            <div className="relative mt-4">
              <div aria-live="assertive" className="pointer-events-none absolute inset-x-0 -top-12 z-30 flex justify-center">
                {toast && (
                  <span key={toast.id} className="wof-fade-up rounded-xl bg-[#16251f] px-4 py-2 text-sm font-semibold text-white shadow-lg">
                    {toast.text}
                  </span>
                )}
              </div>
              <Board answer={puzzle.word} guesses={guesses} current={current} shakeRow={shakeRow} revealRow={revealRow} winRow={winRow} highContrast={prefs.highContrast} />
            </div>

            <div className="mt-5">
              {finished && !busy ? (
                <ResultBanner puzzle={puzzle} guesses={guesses} isToday={isToday} onStats={() => setModal('stats')} />
              ) : (
                <Keyboard states={keys} disabled={finished || busy} highContrast={prefs.highContrast} onKey={onKey} onEnter={onEnter} onBackspace={onBackspace} />
              )}
            </div>
            {!finished && (
              <p className="mt-3 text-center text-xs text-[#6b746d]">
                {WOF_MAX_ATTEMPTS - guesses.length} of {WOF_MAX_ATTEMPTS} tries left{prefs.hardMode ? ' · Hard mode' : ''}{!isToday ? ' · Archive game (not counted in your streak)' : ''}
              </p>
            )}
          </section>

          {/* right: scripture, share, reflection */}
          <div className="order-2 flex flex-col gap-4 lg:order-3">
            <div className="lg:hidden">{scripture(true)}</div>
            <div className="hidden lg:block">{scripture(false)}</div>
            <ShareButton disabled={!finished} onShare={share} label={finished ? 'Share your achievement' : 'Finish to share your result'} />
            {finished && <ReflectionCard puzzle={puzzle} entry={saved.journal[activeKey]} onSave={(text) => setSaved((s) => ({ ...s, journal: { ...s.journal, [activeKey]: { text, updatedAt: Date.now() } } }))} />}
          </div>
        </div>
      </div>

      <HowToPlay open={modal === 'help'} onClose={() => setModal(null)} highContrast={prefs.highContrast} />
      <StatsModal open={modal === 'stats'} onClose={() => setModal(null)} stats={stats} lastAttempts={outcome === 'won' ? guesses.length : null} finished={finished} onShare={share} />
      <SettingsModal open={modal === 'settings'} onClose={() => setModal(null)} prefs={prefs} hardModeLocked={hardModeLocked} onChange={(p) => setSaved((s) => ({ ...s, prefs: p }))} />
      <LeaderboardModal open={modal === 'board'} onClose={() => setModal(null)} data={board} />
      <ArchiveModal open={modal === 'archive'} onClose={() => setModal(null)} todayKey={todayKey} games={saved.games} activeKey={activeKey} onPick={pickArchive} />
      <SavedVersesModal
        open={modal === 'saved'}
        onClose={() => setModal(null)}
        bookmarks={saved.bookmarks}
        journal={saved.journal}
        onRemove={(k) => setSaved((s) => ({ ...s, bookmarks: s.bookmarks.filter((b) => b !== k) }))}
      />
    </div>
  );
};

export default WordOfFaithPage;
