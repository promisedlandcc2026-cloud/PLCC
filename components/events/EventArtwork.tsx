/**
 * Event Appearance display (Dec 12 2026). One renderer for the live signup page, the RSVP
 * dashboard and the Create / Edit previews, so staff see exactly what members will see.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, Clock, MapPin, UserPlus } from 'lucide-react';
import {
  artworkImageStyle,
  resolveArtwork,
  type ArtworkSlot,
  type EventAppearance,
} from '../../api/_utils/eventAppearance';

/** An image framed by its saved focal point + zoom. Fills its parent; the parent sets the shape. */
export const ArtworkImg: React.FC<{
  appearance?: EventAppearance | null;
  slot: ArtworkSlot;
  alt?: string;
  className?: string;
  /** Override (cropper / editor previews). */
  image?: { url: string; x: number; y: number; zoom: number } | null;
  eager?: boolean;
  style?: React.CSSProperties;
}> = ({ appearance, slot, alt = '', className = '', image, eager, style }) => {
  const art = image || resolveArtwork(appearance, slot);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [art.url]);
  // A broken link (deleted file) falls back to the PLCC default rather than an empty box.
  const shown = failed ? resolveArtwork(null, slot) : art;
  return (
    <div className={`relative overflow-hidden bg-[#1d372c] ${className}`} style={style}>
      <img
        src={shown.url}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="absolute inset-0 select-none"
        style={artworkImageStyle(shown) as React.CSSProperties}
      />
    </div>
  );
};

/** Width of an element (layout width, unaffected by CSS scale), for size-aware layouts. */
export function useElementWidth<T extends HTMLElement>(initial?: number) {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState<number>(
    initial ?? (typeof window !== 'undefined' ? window.innerWidth : 1024)
  );
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.offsetWidth || width);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [ref, width] as const;
}

export type SignupHeaderProps = {
  appearance?: EventAppearance | null;
  name: string;
  dateLabel?: string;
  timeLabel?: string;
  location?: string;
  description?: string;
  signupOpen: boolean;
  /** Shown under the title (e.g. "Sign up so we know how many to plan for."). */
  note?: string;
  onRegister?: () => void;
  /** In previews the button does nothing. */
  preview?: boolean;
};

/**
 * Top of the public signup page: hero banner across the page, then the event card with the
 * featured image. Lays itself out for phones or desktop from its own width.
 */
export const EventSignupHeader: React.FC<SignupHeaderProps> = ({
  appearance,
  name,
  dateLabel,
  timeLabel,
  location,
  description,
  signupOpen,
  note,
  onRegister,
  preview,
}) => {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const mobile = width < 640;
  return (
    <div ref={ref} className="w-full" data-testid="event-signup-header">
      <ArtworkImg
        appearance={appearance}
        slot="hero"
        eager
        className={mobile ? 'w-full h-[132px]' : 'w-full h-[220px] lg:h-[260px]'}
      />
      <div className={mobile ? 'px-3 -mt-8' : 'px-6 -mt-14'}>
        <div
          className={`relative mx-auto max-w-4xl bg-white border border-[#0d1a14]/8 shadow-[0_18px_50px_rgba(13,26,20,0.12)] ${
            mobile ? 'rounded-2xl p-3.5' : 'rounded-[1.75rem] p-5 flex items-center gap-6'
          }`}
        >
          <ArtworkImg
            appearance={appearance}
            slot="featured"
            eager
            alt={name}
            className={
              mobile
                ? 'w-full aspect-[2/1] rounded-xl'
                : 'w-[260px] lg:w-[300px] shrink-0 aspect-[2/1] rounded-2xl'
            }
          />
          <div className={`min-w-0 flex-1 ${mobile ? 'mt-3.5' : ''}`}>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#1d372c]/70">
              Promised Land Christian Center
            </p>
            <h1
              className={`font-black tracking-tight leading-tight text-[#1d372c] break-words ${
                mobile ? 'text-2xl mt-1' : 'text-3xl lg:text-[2.1rem] mt-1.5'
              }`}
            >
              {name || 'Event title'}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-[#0d1a14]/80">
              {dateLabel ? (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={15} className="text-[#1d372c]" />
                  {dateLabel}
                </span>
              ) : null}
              {timeLabel ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={15} className="text-[#1d372c]" />
                  {timeLabel}
                </span>
              ) : null}
              {location ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={15} className="text-[#1d372c]" />
                  {location}
                </span>
              ) : null}
            </div>
            {description ? (
              <p className="mt-2 text-sm text-gray-600 leading-relaxed whitespace-pre-line line-clamp-4">{description}</p>
            ) : null}
            {note ? <p className="mt-2 text-xs text-gray-500 leading-relaxed">{note}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {signupOpen ? (
                <button
                  type="button"
                  onClick={preview ? undefined : onRegister}
                  tabIndex={preview ? -1 : undefined}
                  className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#1d372c] text-amber-50 text-sm font-bold hover:bg-[#12231c] ${
                    mobile ? 'w-full' : ''
                  }`}
                >
                  <UserPlus size={16} />
                  Register now
                </button>
              ) : null}
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ring-1 ring-inset ${
                  signupOpen
                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-600/15'
                    : 'bg-gray-100 text-gray-600 ring-gray-400/20'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${signupOpen ? 'bg-emerald-500' : 'bg-gray-400'}`} aria-hidden />
                {signupOpen ? 'Online signup open' : 'Online signup closed'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/** "2026-12-31" → "Thu, Dec 31, 2026"; anything else unchanged. */
export function prettyEventDate(raw?: string | null): string {
  const ymd = String(raw || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return String(raw || '');
  const d = new Date(`${ymd}T12:00:00`);
  if (Number.isNaN(d.getTime())) return String(raw || '');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
