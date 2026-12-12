/**
 * Event Appearance (Dec 12 2026): per-event artwork for the RSVP dashboard and the public
 * signup page. Shared by the browser (Create / Edit event, previews) and the API (save checks).
 *
 * Stored on events.appearance (jsonb):
 *   { hero: ArtworkImage | null, featured: ArtworkImage | null }
 * Each image keeps the ORIGINAL upload plus how it is framed (focal point + zoom), so staff can
 * re-crop or reposition at any time without uploading again. Nothing about any one event is
 * built in: an event with no artwork shows the PLCC default artwork.
 */

export type ArtworkSlot = 'hero' | 'featured';

export type ArtworkImage = {
  /** Public URL of the original image (existing event-images storage). */
  url: string;
  /** Focal point, 0–100 (% from left / top). */
  x: number;
  y: number;
  /** 1 = fill the frame; up to 4 = zoomed in. */
  zoom: number;
  /** Original pixel size, when known (used for the "may look soft" hint). */
  width?: number | null;
  height?: number | null;
};

export type EventAppearance = {
  hero: ArtworkImage | null;
  featured: ArtworkImage | null;
};

export type ArtworkSlotSpec = {
  slot: ArtworkSlot;
  label: string;
  help: string;
  width: number;
  height: number;
  /** width / height */
  ratio: number;
  defaultUrl: string;
};

export const ARTWORK_SLOTS: Record<ArtworkSlot, ArtworkSlotSpec> = {
  hero: {
    slot: 'hero',
    label: 'Hero Banner',
    help: 'Wide banner across the top of the signup page and the RSVP dashboard.',
    width: 2400,
    height: 400,
    ratio: 6,
    defaultUrl: '/event-art/plcc-default-hero.svg',
  },
  featured: {
    slot: 'featured',
    label: 'Featured Event Image',
    help: 'The event’s picture beside its title, date and time.',
    width: 1200,
    height: 600,
    ratio: 2,
    defaultUrl: '/event-art/plcc-default-featured.svg',
  },
};

export const EMPTY_APPEARANCE: EventAppearance = { hero: null, featured: null };

const MAX_URL_LENGTH = 1000;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** https:// or a same-site path ("/event-art/…"); never javascript:, data:, or //host. */
export function isSafeArtworkUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const url = raw.trim();
  if (!url || url.length > MAX_URL_LENGTH) return false;
  if (url.startsWith('/')) return !url.startsWith('//') && !/[\s"'<>\\]/.test(url);
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !/[\s"'<>]/.test(url);
  } catch {
    return false;
  }
}

function cleanNumber(raw: unknown, fallback: number, lo: number, hi: number): number | null {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.round(clamp(n, lo, hi) * 100) / 100;
}

function cleanImage(raw: unknown, strict: boolean): ArtworkImage | null | 'invalid' {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return strict ? 'invalid' : null;
  const r = raw as Record<string, unknown>;
  if (!isSafeArtworkUrl(r.url)) return strict ? 'invalid' : null;
  const x = cleanNumber(r.x, 50, 0, 100);
  const y = cleanNumber(r.y, 50, 0, 100);
  const zoom = cleanNumber(r.zoom, 1, MIN_ZOOM, MAX_ZOOM);
  if (x == null || y == null || zoom == null) return strict ? 'invalid' : null;
  const dim = (v: unknown) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 && n < 100_000 ? n : null;
  };
  return { url: String(r.url).trim(), x, y, zoom, width: dim(r.width), height: dim(r.height) };
}

/**
 * Clean an appearance value.
 * strict (saving): anything malformed → null (the API answers 400).
 * lenient (reading): drop what's malformed, keep the rest.
 * Returns EMPTY_APPEARANCE-shaped object; `null` only for strict failures.
 */
export function cleanAppearance(raw: unknown, strict = false): EventAppearance | null {
  if (raw === null || raw === undefined || raw === '') return { ...EMPTY_APPEARANCE };
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return strict ? null : { ...EMPTY_APPEARANCE };
    }
  }
  if (typeof value !== 'object' || Array.isArray(value) || value === null) {
    return strict ? null : { ...EMPTY_APPEARANCE };
  }
  const v = value as Record<string, unknown>;
  const hero = cleanImage(v.hero, strict);
  const featured = cleanImage(v.featured, strict);
  if (hero === 'invalid' || featured === 'invalid') return null;
  return { hero, featured };
}

/** What goes in the events.appearance column: null when the event uses the defaults. */
export function appearanceForStorage(a: EventAppearance | null | undefined): EventAppearance | null {
  if (!a || (!a.hero && !a.featured)) return null;
  return { hero: a.hero || null, featured: a.featured || null };
}

export type ResolvedArtwork = ArtworkImage & { isDefault: boolean };

/** The image to show for a slot: the event's own artwork, or the PLCC default. */
export function resolveArtwork(appearance: EventAppearance | null | undefined, slot: ArtworkSlot): ResolvedArtwork {
  const own = appearance?.[slot];
  if (own && isSafeArtworkUrl(own.url)) return { ...own, isDefault: false };
  const spec = ARTWORK_SLOTS[slot];
  return { url: spec.defaultUrl, x: 50, y: 50, zoom: 1, width: spec.width, height: spec.height, isDefault: true };
}

/**
 * Inline style for an <img> filling a frame (object-fit: cover) framed by focal point + zoom.
 * The same style is used in the cropper, the previews and the live pages, so what staff see
 * while adjusting is exactly what members see.
 */
export function artworkImageStyle(img: Pick<ArtworkImage, 'x' | 'y' | 'zoom'>): Record<string, string> {
  const x = clamp(Number(img.x) || 0, 0, 100);
  const y = clamp(Number(img.y) || 0, 0, 100);
  const zoom = clamp(Number(img.zoom) || 1, MIN_ZOOM, MAX_ZOOM);
  return {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: `${x}% ${y}%`,
    transform: zoom === 1 ? 'none' : `scale(${zoom})`,
    transformOrigin: `${x}% ${y}%`,
  };
}

/** A soft-image warning when the original is smaller than the recommended size. */
export function lowResolutionNote(img: Pick<ArtworkImage, 'width' | 'height' | 'zoom'>, slot: ArtworkSlot): string | null {
  const spec = ARTWORK_SLOTS[slot];
  const w = Number(img.width) || 0;
  const h = Number(img.height) || 0;
  if (!w || !h) return null;
  const zoom = Number(img.zoom) || 1;
  // Pixels actually used across the frame's width once cropped to the slot's shape.
  const coverScale = Math.max(spec.width / w, spec.height / h) * zoom;
  if (coverScale <= 1.6) return null;
  return `This image is ${w} × ${h} px, smaller than the recommended ${spec.width} × ${spec.height} px. It may look soft on large screens.`;
}

/** Original file sizes kept small enough for mobile data and the upload limit. */
export const ORIGINAL_MAX_EDGE = 2800;
export const MAX_SOURCE_FILE_BYTES = 15 * 1024 * 1024;
