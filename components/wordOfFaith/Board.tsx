import React from 'react';
import { Delete } from 'lucide-react';
import { evaluateGuess, type KeyState, type LetterState } from '../../lib/wordOfFaith/logic';
import { WOF_MAX_ATTEMPTS } from '../../lib/wordOfFaith/puzzles';

/** PLCC tile colours (green = right spot, gold = in the word). High contrast swaps to orange/blue. */
export function tileTone(state: LetterState | KeyState | 'empty' | 'typing', highContrast: boolean): string {
  switch (state) {
    case 'correct':
      return highContrast
        ? 'bg-[#E46F12] border-[#E46F12] text-white wof-glow-hc'
        : 'bg-[#1f4a36] border-[#1f4a36] text-white wof-glow';
    case 'present':
      return highContrast ? 'bg-[#2F7BD8] border-[#2F7BD8] text-white' : 'bg-[#D4A64A] border-[#D4A64A] text-white';
    case 'absent':
      return 'bg-[#E4DFD3] border-[#E4DFD3] text-[#1d372c]';
    case 'typing':
      return 'bg-white border-[#1d372c]/45 text-[#16251f]';
    default:
      return 'bg-white/70 border-[#D9D0BC] text-[#16251f]';
  }
}

export const WofStyles: React.FC = () => (
  <style>{`
    .font-fraunces { font-family: 'Fraunces', Georgia, serif; }
    @keyframes wof-flip { 0% { transform: rotateX(0) } 50% { transform: rotateX(90deg) } 100% { transform: rotateX(0) } }
    @keyframes wof-pop { 0% { transform: scale(1) } 50% { transform: scale(1.08) } 100% { transform: scale(1) } }
    @keyframes wof-shake { 10%,90% { transform: translateX(-2px) } 20%,80% { transform: translateX(4px) } 30%,50%,70% { transform: translateX(-6px) } 40%,60% { transform: translateX(6px) } }
    @keyframes wof-bounce { 0%,20% { transform: translateY(0) } 40% { transform: translateY(-14px) } 60% { transform: translateY(2px) } 80% { transform: translateY(-4px) } 100% { transform: translateY(0) } }
    @keyframes wof-fade-up { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
    .wof-flip { animation: wof-flip 520ms ease both; }
    .wof-pop { animation: wof-pop 110ms ease-out; }
    .wof-shake { animation: wof-shake 420ms ease; }
    .wof-bounce { animation: wof-bounce 900ms ease both; }
    .wof-fade-up { animation: wof-fade-up 260ms ease both; }
    /* Letters in the right spot light up and stay lit. */
    .wof-glow { box-shadow: 0 0 0 2px rgba(212,166,74,0.55), 0 0 18px rgba(212,166,74,0.55); }
    .wof-glow-hc { box-shadow: 0 0 0 2px rgba(228,111,18,0.45), 0 0 18px rgba(228,111,18,0.5); }
    /* Used letters that are not in the word fade out on the keyboard. */
    .wof-key-out { background: #ECE7DC; border-color: #ECE7DC; color: rgba(29,55,44,0.28); box-shadow: none; }
    @media (prefers-reduced-motion: reduce) { .wof-flip, .wof-pop, .wof-shake, .wof-bounce, .wof-fade-up { animation: none !important; } }
  `}</style>
);

interface BoardProps {
  answer: string;
  guesses: string[];
  current: string;
  shakeRow: number | null;
  revealRow: number | null; // row that just got submitted (flip animation)
  winRow: number | null;
  highContrast: boolean;
}

export const Board: React.FC<BoardProps> = ({ answer, guesses, current, shakeRow, revealRow, winRow, highContrast }) => {
  const rows = Array.from({ length: WOF_MAX_ATTEMPTS }, (_, r) => r);
  const n = answer.length;
  // Letters already found in the right spot, shown faintly in the row being typed as a reminder.
  const known: string[] = Array(n).fill('');
  for (const g of guesses) {
    const st = evaluateGuess(g, answer);
    for (let i = 0; i < n; i++) if (st[i] === 'correct') known[i] = g[i];
  }
  const solved = guesses.some((g) => g.toUpperCase() === answer.toUpperCase());
  const width = n === 7 ? 'max-w-[340px] min-[400px]:max-w-[370px] sm:max-w-[430px]' : n === 6 ? 'max-w-[320px] min-[400px]:max-w-[350px] sm:max-w-[400px]' : 'max-w-[290px] min-[400px]:max-w-[320px] sm:max-w-[350px]';
  const text = n === 7 ? 'text-xl sm:text-[1.65rem]' : n === 6 ? 'text-[1.4rem] sm:text-[1.8rem]' : 'text-[1.65rem] sm:text-3xl';
  return (
    <div role="grid" aria-label="Word of Faith board" className={`mx-auto grid w-full gap-1.5 sm:gap-2 ${width}`}>
      {rows.map((r) => {
        const submitted = r < guesses.length;
        const word = submitted ? guesses[r] : r === guesses.length ? current : '';
        const states = submitted ? evaluateGuess(guesses[r], answer) : null;
        return (
          <div
            key={r}
            role="row"
            className={`grid gap-1 min-[400px]:gap-1.5 sm:gap-2 ${shakeRow === r ? 'wof-shake' : ''}`}
            style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: n }, (_, c) => {
              const ch = word[c] || '';
              const state = states ? states[c] : ch ? 'typing' : 'empty';
              const hint = !submitted && !ch && !solved && r === guesses.length ? known[c] : '';
              const flip = submitted && revealRow === r;
              const bounce = winRow === r;
              const label = states ? `${ch}, ${state === 'correct' ? 'correct spot' : state === 'present' ? 'in the word, wrong spot' : 'not in the word'}` : ch || 'empty';
              return (
                <div
                  key={c}
                  role="gridcell"
                  aria-label={label}
                  className={[
                    `flex aspect-square items-center justify-center rounded-lg border-2 font-fraunces ${text} font-semibold uppercase leading-none shadow-[0_1px_0_rgba(22,37,31,0.06)] select-none`,
                    tileTone(state, highContrast),
                    flip ? 'wof-flip' : '',
                    bounce ? 'wof-bounce' : '',
                    !submitted && ch && r === guesses.length && c === current.length - 1 ? 'wof-pop' : '',
                  ].join(' ')}
                  style={flip || bounce ? { animationDelay: `${c * (bounce ? 90 : 160)}ms` } : undefined}
                >
                  {ch || (hint ? <span aria-hidden="true" className="text-[#1f4a36]/25">{hint}</span> : null)}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

interface KeyboardProps {
  states: Record<string, KeyState>;
  disabled: boolean;
  highContrast: boolean;
  onKey: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
}

export const Keyboard: React.FC<KeyboardProps> = ({ states, disabled, highContrast, onKey, onEnter, onBackspace }) => {
  const keyTone = (s: KeyState | undefined) => {
    if (s === 'correct' || s === 'present') return tileTone(s, highContrast);
    if (s === 'absent') return 'wof-key-out';
    return 'bg-[#EFEAE0] border-[#E3DCCD] text-[#16251f] hover:bg-[#E6DFD0]';
  };
  const base =
    'flex h-12 min-w-0 items-center justify-center rounded-lg border font-semibold uppercase transition-colors active:scale-[0.96] disabled:opacity-60 sm:h-[52px] text-[0.95rem] sm:text-base touch-manipulation';
  return (
    <div aria-label="Keyboard" className="mx-auto w-full max-w-[520px] select-none space-y-1.5 sm:space-y-2">
      {ROWS.map((row, i) => (
        <div key={row} className="flex justify-center gap-1 sm:gap-1.5">
          {i === 1 && <div className="w-[4%]" aria-hidden="true" />}
          {i === 2 && (
            <button
              type="button"
              disabled={disabled}
              onClick={onEnter}
              className={`${base} flex-[1.6] bg-[#1d372c] border-[#1d372c] text-white !text-[11px] sm:!text-sm hover:bg-[#16251f]`}
            >
              Enter
            </button>
          )}
          {row.split('').map((k) => (
            <button
              key={k}
              type="button"
              disabled={disabled}
              onClick={() => onKey(k)}
              aria-label={`${k}${states[k] === 'absent' ? ', not in the word' : states[k] === 'present' ? ', in the word' : states[k] === 'correct' ? ', right spot' : ''}`}
              className={`${base} flex-1 ${keyTone(states[k])}`}
            >
              {k}
            </button>
          ))}
          {i === 2 && (
            <button
              type="button"
              disabled={disabled}
              onClick={onBackspace}
              aria-label="Delete letter"
              className={`${base} flex-[1.6] bg-[#1d372c] border-[#1d372c] text-white hover:bg-[#16251f]`}
            >
              <Delete className="h-5 w-5" />
            </button>
          )}
          {i === 1 && <div className="w-[4%]" aria-hidden="true" />}
        </div>
      ))}
    </div>
  );
};
