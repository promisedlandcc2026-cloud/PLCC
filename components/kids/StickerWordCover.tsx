import { useRef, useState, type PointerEvent } from 'react';
import { sticker } from '../ui/StickerFlood';

const columns = 6;
const rows = 3;
const total = columns * rows;
const artwork = [
  sticker('star'), '/images/awc-bucks/coin-64.png', sticker('heart'), '/images/plcc-mark.png',
];
type Point = { x: number; y: number };

export default function StickerWordCover({ word, onReveal }: { word: string; onReveal: () => void }) {
  const removed = useRef(new Set<number>());
  const [cleared, setCleared] = useState<number[]>([]);
  const previous = useRef<Point | null>(null);

  function publish() {
    if (removed.current.size === cleared.length) return;
    setCleared([...removed.current]);
    if (removed.current.size === total) onReveal();
  }

  function sweep(event: PointerEvent<HTMLDivElement>) {
    if (removed.current.size === total) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const point = {
      x: (event.clientX - bounds.left) * columns / bounds.width,
      y: (event.clientY - bounds.top) * rows / bounds.height,
    };
    const start = previous.current ?? point;
    previous.current = point;
    const distance = Math.max(Math.abs(point.x - start.x), Math.abs(point.y - start.y));
    const steps = Math.max(1, Math.min(32, Math.ceil(distance * 3)));
    for (let i = 0; i <= steps; i++) {
      const x = Math.floor(start.x + (point.x - start.x) * i / steps);
      const y = Math.floor(start.y + (point.y - start.y) * i / steps);
      if (x >= 0 && x < columns && y >= 0 && y < rows) removed.current.add(y * columns + x);
    }
    publish();
  }

  const resetPointer = () => { previous.current = null; };
  const complete = cleared.length === total;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Sweep the stickers aside with your mouse or finger to uncover today’s word.</p>
      <div className="relative isolate flex h-48 max-w-xl touch-none select-none items-center justify-center overflow-hidden rounded-2xl border border-[#dbceae] bg-[#fff9e6] sm:h-60"
        onPointerMove={sweep} onPointerLeave={resetPointer} onPointerCancel={resetPointer}
        onPointerDown={event => {
          resetPointer();
          if (event.pointerType !== 'mouse') event.currentTarget.setPointerCapture(event.pointerId);
          sweep(event);
        }}
        onPointerUp={resetPointer} onLostPointerCapture={resetPointer}>
        <p aria-hidden={!complete} className="px-2 text-center text-[clamp(1.5rem,7vw,3rem)] font-black tracking-wider text-[#123e2b]">{word}</p>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-6 grid-rows-3">
          {Array.from({ length: total }, (_, index) => {
            const moved = cleared.includes(index);
            return (
              <div key={index} className={`flex items-center justify-center bg-[#e0eddc] motion-safe:transition-[transform,opacity] motion-safe:duration-300 ${moved ? 'opacity-0' : ''}`}
                style={{ transform: moved ? `translate(${index % 2 ? 65 : -65}%,60%) rotate(${index % 2 ? 18 : -18}deg)` : undefined }}>
                <img draggable={false} alt="" src={artwork[index % artwork.length]}
                  className="h-[88%] w-[88%] object-contain"
                  style={{ transform: `rotate(${(index % 5 - 2) * 8}deg)` }} />
              </div>
            );
          })}
        </div>
      </div>
      {!complete && <button type="button" className="min-h-11 rounded-xl border border-[#cdd9d0] px-4 font-bold"
        onClick={() => {
          for (let index = 0; index < total; index++) removed.current.add(index);
          publish();
        }}>Reveal without sweeping</button>}
    </div>
  );
}
