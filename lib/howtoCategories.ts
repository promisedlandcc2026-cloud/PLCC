import { Role } from '../types';

/**
 * PLCC ONE "How To" sections (Dec 9, 2026 redesign).
 * Stable keys stored on howto_videos.category. Old AWC-era keys
 * (vault / connect / tithe) are read as their PLCC equivalents.
 */
export const HOWTO_CATEGORY_KEYS = [
  'getting-started',
  'profile',
  'tribes',
  'ka-link',
  'giving',
  'events',
  'account',
  'dcb',
] as const;
export type HowToCategoryKey = (typeof HOWTO_CATEGORY_KEYS)[number];

export type HowToCategoryMeta = {
  key: HowToCategoryKey;
  /** Chip / section label */
  label: string;
  /** Short line under the heading */
  blurb: string;
  /** When true, only finance-adjacent roles see this section */
  financeOnly?: boolean;
};

export const HOWTO_CATEGORIES: HowToCategoryMeta[] = [
  { key: 'getting-started', label: 'Getting Started', blurb: 'Create your account and sign in to PLCC ONE' },
  { key: 'profile', label: 'Your Profile', blurb: 'Your photo, bio, household and church records in Canaan' },
  { key: 'tribes', label: 'Tribes', blurb: 'The community feed, posts and the Bible' },
  { key: 'ka-link', label: 'Ka Link', blurb: 'Prayer rooms, messages and live calls' },
  { key: 'giving', label: 'Giving', blurb: 'Tithes and offerings with Firstfruits' },
  { key: 'events', label: 'Events', blurb: 'Church events and sign-ups' },
  { key: 'account', label: 'Account & Support', blurb: 'Passwords, phone sign-in and getting help' },
  { key: 'dcb', label: 'Finance team', blurb: 'Digital Contribution Book — finance team', financeOnly: true },
];

export const DEFAULT_HOWTO_CATEGORY: HowToCategoryKey = 'getting-started';

const LEGACY: Record<string, HowToCategoryKey> = {
  vault: 'profile',
  connect: 'tribes',
  tithe: 'giving',
};

/** Same circle that already sees the Finance / DCB link in nav. */
export const HOWTO_DCB_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.ADMIN_STAFF,
  Role.PASTOR,
  Role.FIRST_LADY,
  Role.FINANCE,
  Role.SECRETARY,
  Role.ASST_SECRETARY,
];

/** Who can add, edit and remove how-to videos (matches the server). */
export const HOWTO_EDITOR_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.ADMIN_STAFF, Role.PASTOR];

export function isHowToCategoryKey(value: unknown): value is HowToCategoryKey {
  return typeof value === 'string' && (HOWTO_CATEGORY_KEYS as readonly string[]).includes(value);
}

export function normalizeHowToCategory(value: unknown): HowToCategoryKey {
  if (isHowToCategoryKey(value)) return value;
  return LEGACY[String(value || '')] || DEFAULT_HOWTO_CATEGORY;
}

export function canViewHowToDcb(role: string | Role | null | undefined): boolean {
  if (!role) return false;
  return HOWTO_DCB_ROLES.includes(role as Role);
}

export function canEditHowTo(role: string | Role | null | undefined): boolean {
  if (!role) return false;
  return HOWTO_EDITOR_ROLES.includes(role as Role);
}

export function howToCategoryMeta(key: HowToCategoryKey): HowToCategoryMeta {
  return HOWTO_CATEGORIES.find((c) => c.key === key) || HOWTO_CATEGORIES[0];
}

/** YouTube video id from any common link shape (watch, youtu.be, shorts, live, embed). */
export function youtubeIdFromUrl(url: string): string | null {
  const u = String(url || '').trim();
  const m =
    u.match(/youtu\.be\/([A-Za-z0-9_-]{11})/) ||
    u.match(/[?&]v=([A-Za-z0-9_-]{11})/) ||
    u.match(/youtube\.com\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** Live now? A video with no go-live time is always live. */
export function isHowToLive(availableAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!availableAt) return true;
  const t = Date.parse(availableAt);
  return Number.isNaN(t) || t <= now;
}
