/**
 * Ministry Discovery page (Dec 12 2026). Pure, no I/O — shared by the server and the client.
 *
 * What a registered PLCC member sees when they open a department they have not joined: an
 * invitation to the ministry, not its internal workspace. Each department writes its own
 * headline, welcome, reasons to join, photos and videos, objectives, testimonies, expectations
 * and closing invitation; leaders, activities, mission, responsibilities and the member count
 * always come live from the department's own records. Stored as JSON in
 * public.department_discovery (supabase/migrations/20261212120000_department_discovery.sql),
 * with a published copy and a draft only customizers see.
 *
 * Everything in here is meant to be public to the church: no prayer requests, schedules, money,
 * children's details or member lists are ever part of it.
 */
import { BANNER_PRESETS, embedSrc, type BannerPreset, type WorkspaceBanner } from './workspace.js';

export const DISCOVERY_SCHEMA = 1 as const;

export const DISCOVERY_SECTIONS = ['purpose', 'gallery', 'focus', 'leaders', 'activities', 'testimonies', 'expect', 'join'] as const;
export type DiscoverySectionType = (typeof DISCOVERY_SECTIONS)[number];

export const DISCOVERY_ICONS = ['Heart', 'Sparkles', 'Users', 'HandHeart', 'BookOpen', 'Flame', 'Star', 'Sun', 'Shield', 'Crown', 'Music', 'Megaphone', 'Target', 'Lightbulb', 'Globe', 'Baby', 'Mic', 'Camera'] as const;

export type Benefit = { title: string; text: string; icon: string };
export type Photo = { path: string; caption: string };
export type Testimony = { name: string; role: string; text: string };

export type DiscoverySection = {
  id: string;
  type: DiscoverySectionType;
  hidden?: boolean;
  /** Heading override; empty = the usual heading. */
  title?: string;
  /** A line under the heading. */
  intro?: string;
  /** purpose */
  benefits?: Benefit[];
  /** gallery */
  photos?: Photo[];
  videos?: string[];
  /** focus: objectives on top of the department's own responsibilities */
  objectives?: string[];
  /** testimonies */
  testimonies?: Testimony[];
  /** expect */
  requirements?: string[];
  commitment?: string;
  /** join */
  message?: string;
};

export type DiscoveryHero = {
  headline?: string;
  welcome?: string;
  banner: WorkspaceBanner;
  bannerPosition: 'top' | 'center' | 'bottom';
  /** Show the "Meet our leaders" button (scrolls to Leadership). */
  showLeadersButton: boolean;
};

export type DiscoveryConfig = { schema: typeof DISCOVERY_SCHEMA; hero: DiscoveryHero; sections: DiscoverySection[] };

export const DISCOVERY_LIMITS = {
  headline: 120, welcome: 500, title: 60, intro: 240,
  benefits: 6, benefitTitle: 60, benefitText: 240,
  photos: 12, caption: 120, videos: 4,
  list: 10, listItem: 200, commitment: 600,
  testimonies: 6, testimonyName: 60, testimonyRole: 60, testimonyText: 500,
  message: 500,
} as const;

export const SECTION_DEFAULT_TITLES: Record<DiscoverySectionType, string> = {
  purpose: 'Discover your purpose',
  gallery: 'Life in our ministry',
  focus: 'Our focus',
  leaders: 'Ministry leadership',
  activities: 'Upcoming activities',
  testimonies: 'Member testimonies',
  expect: 'What to expect',
  join: 'Join our ministry',
};

/** Sections that only show what the department typed (hidden when empty). */
export const CONTENT_SECTIONS: readonly DiscoverySectionType[] = ['purpose', 'gallery', 'testimonies', 'expect'];

const PHOTO_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/i;
const ID = /^[a-z0-9_-]{1,40}$/i;

function str(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  const t = v.replace(/\u0000/g, '').trim();
  return t.length > max ? null : t;
}

function list(v: unknown, maxItems: number, maxLen: number, strict: boolean): string[] | null {
  const arr = Array.isArray(v) ? v : [];
  if (arr.length > maxItems && strict) return null;
  const out: string[] = [];
  for (const item of arr.slice(0, maxItems)) {
    const t = str(item, maxLen);
    if (t === null) { if (strict) return null; continue; }
    if (t) out.push(t);
  }
  return out;
}

function cleanBanner(v: unknown, departmentId?: string): WorkspaceBanner | null {
  const b = v as Record<string, unknown> | undefined;
  if (!b) return { kind: 'preset', preset: 'sunrise' };
  if (b.kind === 'preset' && (BANNER_PRESETS as readonly string[]).includes(b.preset as string)) return { kind: 'preset', preset: b.preset as BannerPreset };
  if (b.kind === 'upload' && typeof b.path === 'string' && PHOTO_PATH.test(b.path) && (!departmentId || b.path.startsWith(`${departmentId}/`))) return { kind: 'upload', path: b.path };
  return null;
}

function cleanSection(raw: unknown, strict: boolean, departmentId?: string): DiscoverySection | null {
  const s = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null;
  if (!s) return null;
  const type = s.type as DiscoverySectionType;
  if (!(DISCOVERY_SECTIONS as readonly string[]).includes(type)) return null;
  if (typeof s.id !== 'string' || !ID.test(s.id)) return null;
  const title = str(s.title, DISCOVERY_LIMITS.title);
  const intro = str(s.intro, DISCOVERY_LIMITS.intro);
  if ((title === null || intro === null) && strict) return null;
  const out: DiscoverySection = { id: s.id, type };
  if (title) out.title = title;
  if (intro) out.intro = intro;
  if (s.hidden === true) out.hidden = true;
  const fail = () => (strict ? null : out);
  switch (type) {
    case 'purpose': {
      const arr = Array.isArray(s.benefits) ? s.benefits : [];
      if (arr.length > DISCOVERY_LIMITS.benefits && strict) return null;
      const benefits: Benefit[] = [];
      for (const b of arr.slice(0, DISCOVERY_LIMITS.benefits)) {
        const t = str((b as any)?.title, DISCOVERY_LIMITS.benefitTitle);
        const x = str((b as any)?.text, DISCOVERY_LIMITS.benefitText);
        const icon = (DISCOVERY_ICONS as readonly string[]).includes((b as any)?.icon) ? (b as any).icon : 'Sparkles';
        if (t === null || x === null) { if (strict) return null; continue; }
        if (!t && !x) continue;
        if (!t) { if (strict) return null; continue; }
        benefits.push({ title: t, text: x, icon });
      }
      out.benefits = benefits;
      return out;
    }
    case 'gallery': {
      const arr = Array.isArray(s.photos) ? s.photos : [];
      if (arr.length > DISCOVERY_LIMITS.photos && strict) return null;
      const photos: Photo[] = [];
      for (const p of arr.slice(0, DISCOVERY_LIMITS.photos)) {
        const path = (p as any)?.path;
        const caption = str((p as any)?.caption, DISCOVERY_LIMITS.caption);
        // Photos must be ones uploaded for this department.
        if (typeof path !== 'string' || !PHOTO_PATH.test(path) || (departmentId && !path.startsWith(`${departmentId}/`)) || caption === null) { if (strict) return null; continue; }
        photos.push({ path, caption });
      }
      const vids = list(s.videos, DISCOVERY_LIMITS.videos, 500, strict);
      if (!vids) return fail();
      if (strict && vids.some((v) => !embedSrc(v))) return null;
      out.photos = photos;
      out.videos = vids.filter((v) => embedSrc(v));
      return out;
    }
    case 'focus': {
      const objectives = list(s.objectives, DISCOVERY_LIMITS.list, DISCOVERY_LIMITS.listItem, strict);
      if (!objectives) return fail();
      out.objectives = objectives;
      return out;
    }
    case 'testimonies': {
      const arr = Array.isArray(s.testimonies) ? s.testimonies : [];
      if (arr.length > DISCOVERY_LIMITS.testimonies && strict) return null;
      const testimonies: Testimony[] = [];
      for (const t of arr.slice(0, DISCOVERY_LIMITS.testimonies)) {
        const name = str((t as any)?.name, DISCOVERY_LIMITS.testimonyName);
        const role = str((t as any)?.role, DISCOVERY_LIMITS.testimonyRole);
        const text = str((t as any)?.text, DISCOVERY_LIMITS.testimonyText);
        if (name === null || role === null || text === null) { if (strict) return null; continue; }
        if (!name && !text) continue;
        if (!name || !text) { if (strict) return null; continue; }
        testimonies.push({ name, role, text });
      }
      out.testimonies = testimonies;
      return out;
    }
    case 'expect': {
      const requirements = list(s.requirements, DISCOVERY_LIMITS.list, DISCOVERY_LIMITS.listItem, strict);
      const commitment = str(s.commitment, DISCOVERY_LIMITS.commitment);
      if (!requirements || commitment === null) return fail();
      out.requirements = requirements;
      if (commitment) out.commitment = commitment;
      return out;
    }
    case 'join': {
      const message = str(s.message, DISCOVERY_LIMITS.message);
      if (message === null) return fail();
      if (message) out.message = message;
      return out;
    }
    default:
      return out;
  }
}

/**
 * Validate a Discovery page sent by a client (strict: null if anything is wrong), or tidy one
 * read from the database (lenient). Each section type appears once; missing ones are added hidden
 * at the end so a department can always switch them on.
 */
export function cleanDiscovery(input: unknown, strict = true, departmentId?: string): DiscoveryConfig | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const c = input as Record<string, unknown>;
  if (strict && c.schema !== DISCOVERY_SCHEMA) return null;
  const h = (c.hero && typeof c.hero === 'object' ? c.hero : {}) as Record<string, unknown>;
  const headline = str(h.headline, DISCOVERY_LIMITS.headline);
  const welcome = str(h.welcome, DISCOVERY_LIMITS.welcome);
  const banner = cleanBanner(h.banner, departmentId);
  const pos = ['top', 'center', 'bottom'].includes(h.bannerPosition as string) ? (h.bannerPosition as DiscoveryHero['bannerPosition']) : null;
  if (strict && (headline === null || welcome === null || !banner || (h.bannerPosition !== undefined && !pos))) return null;
  const hero: DiscoveryHero = {
    banner: banner || { kind: 'preset', preset: 'sunrise' },
    bannerPosition: pos || 'center',
    showLeadersButton: h.showLeadersButton !== false,
  };
  if (headline) hero.headline = headline;
  if (welcome) hero.welcome = welcome;

  const raw = Array.isArray(c.sections) ? c.sections : [];
  const seen = new Set<string>();
  const ids = new Set<string>();
  const sections: DiscoverySection[] = [];
  for (const r of raw) {
    const s = cleanSection(r, strict, departmentId);
    if (!s || seen.has(s.type) || ids.has(s.id)) { if (strict) return null; continue; }
    seen.add(s.type);
    ids.add(s.id);
    sections.push(s);
  }
  for (const type of DISCOVERY_SECTIONS) if (!seen.has(type)) sections.push({ id: type, type, hidden: true });
  return { schema: DISCOVERY_SCHEMA, hero, sections };
}

/** Every department starts with this: its own records fill Focus, Leadership and Activities. */
export function defaultDiscovery(): DiscoveryConfig {
  return {
    schema: DISCOVERY_SCHEMA,
    hero: { banner: { kind: 'preset', preset: 'sunrise' }, bannerPosition: 'center', showLeadersButton: true },
    sections: DISCOVERY_SECTIONS.map((type) => ({ id: type, type })),
  };
}

/** What a non-customizer receives: hidden sections are left out. */
export function discoveryForViewer(config: DiscoveryConfig, canCustomize: boolean): DiscoveryConfig {
  if (canCustomize) return config;
  return { ...config, sections: config.sections.filter((s) => !s.hidden) };
}

/** Has this section anything to show (department records count for focus/leaders/activities)? */
export function sectionHasContent(s: DiscoverySection, live: { mission: string; responsibilities: number; leaders: number; activities: number }): boolean {
  switch (s.type) {
    case 'purpose': return Boolean(s.benefits?.length);
    case 'gallery': return Boolean(s.photos?.length || s.videos?.length);
    case 'focus': return Boolean(live.mission || live.responsibilities || s.objectives?.length);
    case 'leaders': return live.leaders > 0;
    case 'activities': return live.activities > 0;
    case 'testimonies': return Boolean(s.testimonies?.length);
    case 'expect': return Boolean(s.requirements?.length || s.commitment);
    case 'join': return true;
    default: return false;
  }
}
