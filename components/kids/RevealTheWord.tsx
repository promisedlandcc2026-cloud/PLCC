import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Lightbulb, Star } from 'lucide-react';
import StickerWordCover from './StickerWordCover';
import { claimRevealReward } from '../../lib/kidsBucksClient';
import { isRevealAnswer, REVEAL_REWARD, revealDay, revealPuzzle } from '../../lib/revealTheWord';

const CelebrationStickers = lazy(() => import('./CelebrationStickers'));
const levels = ['Sweep the stickers', 'Build the word', 'Solve the verse'] as const;
const button = 'min-h-11 rounded-xl border border-[#cdd9d0] bg-white px-4 py-2 font-bold text-[#173527] hover:bg-emerald-50 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#173527]';

function WordGame({ childId, day, onReward }: { childId: string; day: string; onReward: () => void }) {
  const puzzle = revealPuzzle(day);
  const storageKey = `plcc:reveal-word:${childId}:${day}`;
  const [saved] = useState(() => {
    try { return localStorage.getItem(storageKey); }
    catch { return null; }
  });
  const [complete, setComplete] = useState(saved === 'done' || saved === 'claim');
  const [needsClaim, setNeedsClaim] = useState(saved === 'claim');
  const [level, setLevel] = useState(0);
  const [solved, setSolved] = useState(false);
  const [hints, setHints] = useState(0);
  const [tiles, setTiles] = useState<number[]>([]);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [celebration, setCelebration] = useState(0);
  const claimInFlight = useRef(false);
  const nextHeading = useRef<HTMLHeadingElement>(null);
  const tileWord = tiles.map(index => puzzle.letters[index]).join('');
  const clue = puzzle.verse.replace(puzzle.word, '_____');
  const hintList = [puzzle.clue, `It starts with ${puzzle.word[0]}.`, `Find it in ${puzzle.reference}.`];

  function celebrate() {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setCelebration(value => value + 1);
  }

  function saveProgress(value: 'claim' | 'done') {
    try { localStorage.setItem(storageKey, value); } catch { /* optional device storage */ }
  }

  async function collectReward() {
    if (claimInFlight.current) return;
    claimInFlight.current = true;
    setBusy(true);
    setFeedback('');
    try {
      const reward = await claimRevealReward(childId, day, puzzle.word);
      setNeedsClaim(false);
      saveProgress('done');
      setFeedback(reward.duplicate ? 'Today’s reward was already collected for this child.' :
        reward.capped ? 'You completed all three levels. This child has reached a Bucks limit.' :
          `You earned ${reward.amount} PLCC Bucks! New balance: ${reward.balance}.`);
      if (!reward.capped) onReward();
    } catch (err) {
      setFeedback(err instanceof Error && err.message !== 'PLCC Bucks request failed.' ? err.message : 'The word is solved. We couldn’t collect your Bucks right now. Try again.');
    } finally {
      claimInFlight.current = false;
      setBusy(false);
    }
  }

  function check(value: string) {
    if (solved || busy || complete) return;
    if (!isRevealAnswer(value, puzzle.word)) {
      setFeedback('Good try. Take another look, or tap Hint.');
      return;
    }
    setFeedback('');
    if (level < 2) {
      setSolved(true);
      celebrate();
      return;
    }
    setComplete(true);
    setNeedsClaim(true);
    saveProgress('claim');
    celebrate();
    void collectReward();
  }

  function next() {
    setLevel(level + 1);
    setSolved(false);
    setHints(0);
    setFeedback('');
    setTiles([]);
    setAnswer('');
    nextHeading.current?.focus();
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    check(level === 1 ? tileWord : answer);
  };

  return <div className="mt-4 space-y-4 border-t border-[#dce6de] pt-4">
    {!complete && <>
      <ol aria-label="Levels" className="grid grid-cols-3 gap-2 text-center text-xs font-bold sm:text-sm">
        {levels.map((name, index) => <li key={name} aria-current={index === level ? 'step' : undefined}
          className={`rounded-xl px-2 py-2 ${index === level ? 'bg-[#123e2b] text-white' : 'bg-[#eef4eb] text-[#284937]'}`}>
          {index + 1}. {name}
        </li>)}
      </ol>
      <h3 ref={nextHeading} tabIndex={-1} className="font-bold outline-none">{levels[level]}</h3>
      {level === 2 && <p className="rounded-xl bg-[#f8f4e7] p-3 text-lg font-semibold">{clue}</p>}
      {level === 0 && <StickerWordCover word={puzzle.word} onReveal={() => setSolved(true)} />}
      {!solved && level > 0 && (<form onSubmit={submit} className="space-y-3">
        {level === 1 ? <>
          <p className="min-h-10 rounded-xl bg-[#f8f4e7] px-3 py-2 font-bold tracking-widest" aria-live="polite">{tileWord || 'Tap letters below'}</p>
          <div className="flex flex-wrap gap-2">
            {[...puzzle.letters].map((letter,index) => <button key={index} type="button" className={button}
              disabled={tiles.includes(index)} onClick={() => setTiles([...tiles,index])}>{letter}</button>)}
          </div>
          <button className={button} type="button" onClick={() => setTiles([])} disabled={!tiles.length}>Clear letters</button>
        </> : <label className="block font-semibold">Missing word
          <input value={answer} maxLength={40} onChange={event => setAnswer(event.target.value)} autoComplete="off"
            className="mt-1 block min-h-11 w-full max-w-xs rounded-xl border border-[#cdd9d0] bg-white px-3" />
        </label>}
        <button type="submit" className={`${button} ${level === 1 ? 'ml-2' : ''}`}
          disabled={busy || (level === 1 ? tileWord.length !== puzzle.letters.length : !answer.trim())}>
          {busy ? 'Checking…' : 'Check answer'}
        </button>
      </form>)}
      {!solved && <>
        <button type="button" className={`${button} inline-flex items-center gap-2`} disabled={hints >= hintList.length}
          onClick={() => setHints(hints + 1)}><Lightbulb size={18} aria-hidden /> Hint</button>
        {hints > 0 && <ul className="space-y-1 rounded-xl bg-amber-50 px-4 py-3 text-sm" aria-live="polite">
          {hintList.slice(0,hints).map(hint => <li key={hint}>{hint}</li>)}
        </ul>}
      </>}
    </>}
    {((solved && level > 0) || complete) && <div className="relative rounded-xl bg-emerald-50 p-4 text-emerald-950">
      <div className="relative z-10 w-fit rounded bg-emerald-50">
        <p className="font-bold" role="status">{complete ? 'You revealed today’s word!' : 'Correct!'}</p>
        <blockquote className="my-1">{puzzle.verse}</blockquote>
        <p className="text-sm font-semibold">{puzzle.reference} · KJV</p>
      </div>
      {celebration > 0 && <Suspense fallback={null}><CelebrationStickers key={celebration} /></Suspense>}
    </div>}
    {feedback && <p role="status" className="text-sm font-semibold">{feedback}</p>}
    {needsClaim && <button type="button" className={button} disabled={busy} onClick={() => void collectReward()}>
      {busy ? 'Collecting Bucks…' : 'Try collecting Bucks again'}
    </button>}
    {solved && !complete && <button type="button" className={button} onClick={next}>Next level</button>}
  </div>;
}

export default function RevealTheWord({childId,onReward,defaultOpen=false}: {childId:string; onReward:()=>void; defaultOpen?:boolean}) {
  const [day, setDay] = useState(revealDay);
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    const clock = window.setInterval(() => setDay(revealDay()), 30_000);
    return () => window.clearInterval(clock);
  }, []);

  return <section className="rounded-[28px] border border-[#dce6de] bg-white p-5 text-[#173527] sm:p-6">
    <div className="flex flex-wrap items-center gap-3">
      <BookOpen size={24} aria-hidden className="text-[#97651f]" />
      <div className="flex-1">
        <h2 className="text-xl font-black">Reveal the Word</h2>
        <p className="flex items-center gap-1 text-sm"><Star size={14} aria-hidden /> Finish all 3 levels to earn {REVEAL_REWARD} PLCC Bucks.</p>
      </div>
      <button type="button" className={button} aria-expanded={open} onClick={() => {setDay(revealDay());setOpen(!open)}}>
        {open ? 'Close game' : 'Play today’s word'}
      </button>
    </div>
    {open && <WordGame key={`${childId}:${day}`} childId={childId} day={day} onReward={onReward} />}
  </section>;
}
