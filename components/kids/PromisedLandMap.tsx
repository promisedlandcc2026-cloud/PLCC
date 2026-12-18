import React from 'react';
import { Check } from 'lucide-react';
import { MAP_PLACES } from '../../lib/kidsBible';

/* A simple, roughly-to-scale drawing of Canaan: Mediterranean coast to the
   west, the Jordan running from the Sea of Galilee down to the Dead Sea.
   Pins sit on top as real buttons so they work with keyboard and screen readers. */

const W = 360;
const H = 480;

export const PL_COLORS = {
  teal: '#0F5E59',
  tealDeep: '#0A4743',
  gold: '#E7B84A',
  sand: '#FBF3E0',
  ink: '#1F2A27',
};

function MapArt({ compact }: { compact?: boolean }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full" aria-hidden>
      <defs>
        <linearGradient id="pl-sea" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6CC3D5" />
          <stop offset="1" stopColor="#9ADBE5" />
        </linearGradient>
        <linearGradient id="pl-land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#CFE3B4" />
          <stop offset="0.5" stopColor="#E9E2B9" />
          <stop offset="1" stopColor="#F2D9A6" />
        </linearGradient>
        <linearGradient id="pl-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4FB3C8" />
          <stop offset="1" stopColor="#2E93AD" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#pl-sea)" />
      {/* gentle waves */}
      {!compact
        ? [70, 150, 230, 310, 390].map((y) => (
            <path key={y} d={`M14,${y} q10,-6 20,0 t20,0`} fill="none" stroke="#FFFFFF" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
          ))
        : null}
      {/* land */}
      <path d="M132,0 C127,80 121,160 114,232 C107,304 92,384 72,480 L360,480 L360,0 Z" fill="url(#pl-land)" />
      <path d="M132,0 C127,80 121,160 114,232 C107,304 92,384 72,480" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeOpacity=".7" />
      {/* central hill country */}
      <path d="M176,130 C210,150 222,210 214,270 C206,330 222,380 210,440 C186,420 168,360 170,300 C172,240 160,180 176,130 Z" fill="#B9CF93" opacity=".55" />
      {/* Jordan valley */}
      <path d="M270,128 C300,170 300,250 296,300 L268,300 C264,250 262,180 270,128 Z" fill="#BFE0A5" opacity=".7" />
      {/* Sea of Galilee */}
      <ellipse cx="283" cy="118" rx="11" ry="17" fill="url(#pl-water)" />
      {/* Jordan River */}
      <path
        d="M283,135 C291,158 275,178 284,204 C293,229 273,248 280,272 C284,288 277,296 282,306"
        fill="none"
        stroke="#2E93AD"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Dead Sea */}
      <path d="M282,304 C300,312 302,360 297,392 C293,414 284,424 276,420 C266,410 264,370 267,340 C269,318 272,306 282,304 Z" fill="url(#pl-water)" />
      {/* compass */}
      {!compact ? (
        <g transform="translate(330,36)">
          <circle r="17" fill="#FFFFFF" opacity=".85" />
          <path d="M0,-12 L5,4 L0,1 L-5,4 Z" fill={PL_COLORS.teal} />
          <text y="13" textAnchor="middle" fontSize="9" fontWeight="700" fill={PL_COLORS.teal}>
            N
          </text>
        </g>
      ) : null}
      {!compact ? (
        <g fontFamily="inherit" fill="#0E5566" fontWeight="600">
          <text x="46" y="250" fontSize="13" transform="rotate(-80 46 250)" textAnchor="middle" opacity=".8" letterSpacing="2">
            MEDITERRANEAN SEA
          </text>
          <text x="306" y="104" fontSize="10.5">Sea of</text>
          <text x="306" y="116" fontSize="10.5">Galilee</text>
          <text x="306" y="364" fontSize="10.5">Dead</text>
          <text x="306" y="376" fontSize="10.5">Sea</text>
          <text x="196" y="452" fontSize="11" textAnchor="middle" fill="#8A6A2E" opacity=".9" letterSpacing="1.5">
            CANAAN
          </text>
        </g>
      ) : null}
    </svg>
  );
}

export function PromisedLandMiniMap() {
  return (
    <div className="relative w-full h-full">
      <MapArt compact />
      {MAP_PLACES.map((p) => (
        <span
          key={p.id}
          aria-hidden
          className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full border-2 border-white"
          style={{ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%`, background: PL_COLORS.gold }}
        />
      ))}
    </div>
  );
}

export default function PromisedLandMap({
  selected,
  visited,
  onSelect,
}: {
  selected: string | null;
  visited: string[];
  onSelect: (id: string) => void;
}) {
  return (
    <div className="relative w-full aspect-[3/4] rounded-[24px] overflow-hidden" style={{ boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.7)' }}>
      <MapArt />
      {MAP_PLACES.map((p) => {
        const on = selected === p.id;
        const seen = visited.includes(p.id);
        const labelLeft = p.label === 'left';
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect(p.id)}
            aria-pressed={on}
            aria-label={`${p.name}${seen ? ', explored' : ''}`}
            className="group absolute flex items-center focus:outline-none"
            style={{
              left: `${(p.x / W) * 100}%`,
              top: `${(p.y / H) * 100}%`,
              // anchor the centre of the round pin (2.5rem wide) on the place, not the whole button
              transform: `translate(${labelLeft ? 'calc(-100% + 1.25rem)' : '-1.25rem'}, -50%)`,
              zIndex: on ? 3 : 2,
              flexDirection: labelLeft ? 'row-reverse' : 'row',
            }}
          >
            <span
              className="relative w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-xl transition-transform group-hover:scale-110 group-focus-visible:ring-4 group-focus-visible:ring-white"
              style={{
                background: on ? PL_COLORS.gold : '#FFFFFF',
                boxShadow: on ? '0 0 0 4px rgba(231,184,74,.45), 0 6px 14px rgba(0,0,0,.25)' : '0 4px 10px rgba(0,0,0,.2)',
                border: `2px solid ${on ? '#FFFFFF' : PL_COLORS.teal}`,
              }}
            >
              <span aria-hidden>{p.emoji}</span>
              {seen ? (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center" aria-hidden>
                  <Check size={10} strokeWidth={4} />
                </span>
              ) : null}
            </span>
            <span
              className={`${labelLeft ? 'mr-1' : 'ml-1'} rounded-full px-2 py-0.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap`}
              style={{ background: on ? PL_COLORS.teal : 'rgba(255,255,255,.92)', color: on ? '#FFFFFF' : PL_COLORS.ink }}
              aria-hidden
            >
              {p.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
