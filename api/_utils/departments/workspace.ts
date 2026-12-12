/**
 * Department Workspaces (Dec 12 2026). Pure, no I/O — shared by the server and the client.
 *
 * Every department has its own workspace: a hero banner, its own tab names and order, and sections
 * of cards (widgets) that leaders arrange with Customize. The configuration is JSON stored in
 * public.department_workspaces (supabase/migrations/20261212090000_department_workspaces.sql):
 * a published copy everyone sees and a draft only customizers see.
 *
 * Widgets never hold business records: data widgets (members, rota, activities, reports…) read the
 * department's live data, which the API has already trimmed to what each viewer may see. Content
 * widgets (text, checklist, links, scripture, embed) hold only what a leader typed into them.
 */
import { cleanSidebar, type SidebarWidget } from './sidebar.js';

export const WORKSPACE_SCHEMA = 1 as const;

/* ------------------------------------------------------------------ tabs */

export const WORKSPACE_TABS = ['overview', 'members', 'schedule', 'activities', 'attendance', 'reports', 'requisitions', 'communication', 'audit', 'settings'] as const;
export type WorkspaceTabKey = (typeof WORKSPACE_TABS)[number];
export const TAB_DEFAULT_LABELS: Record<WorkspaceTabKey, string> = {
  overview: 'Workspace',
  members: 'People',
  schedule: 'Schedule',
  activities: 'Activities',
  attendance: 'Attendance',
  reports: 'Reports',
  requisitions: 'Requisitions',
  communication: 'Announcements',
  audit: 'Audit trail',
  settings: 'Settings',
};
/** The workspace itself and Settings can be renamed and moved but never hidden. */
export const TABS_ALWAYS_SHOWN: readonly WorkspaceTabKey[] = ['overview', 'settings'];
export type WorkspaceTab = { key: WorkspaceTabKey; label?: string; hidden?: boolean };

/* --------------------------------------------------------------- widgets */

export const WIDGET_TYPES = [
  'text',
  'mission',
  'responsibilities',
  'accountability',
  'core_values',
  'leadership',
  'members',
  'quick_actions',
  'stats',
  'checklist',
  'schedule',
  'upcoming',
  'announcements',
  'resources',
  'reports',
  'approvals',
  'scripture',
  'ka_link',
  'embed',
] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

export const WIDGET_SIZES = ['full', 'two_thirds', 'half', 'third'] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];
/** Columns out of 12 on a wide screen. */
export const SIZE_SPAN: Record<WidgetSize, number> = { full: 12, two_thirds: 8, half: 6, third: 4 };

/** Who can see a widget. */
export const VIEW_AUDIENCES = ['everyone', 'members', 'leaders', 'heads'] as const;
export type ViewAudience = (typeof VIEW_AUDIENCES)[number];
/** Who can change a content widget's text/items in place (without the Customize right). */
export const EDIT_AUDIENCES = ['customizers', 'leaders', 'members'] as const;
export type EditAudience = (typeof EDIT_AUDIENCES)[number];

export const CARD_STYLES = ['default', 'elevated', 'outline', 'minimal'] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
/** A widget may also use the accent card (deep green, as on Quick actions). */
export type WidgetStyle = CardStyle | 'accent';

/** Content widgets: what is typed into them can be changed in place by the widget's editors. */
export const CONTENT_WIDGETS: readonly WidgetType[] = ['text', 'checklist', 'resources', 'scripture'];
/** One of each per workspace; the rest may be repeated. */
export const SINGLE_WIDGETS: readonly WidgetType[] = ['mission', 'responsibilities', 'accountability', 'core_values', 'leadership', 'members', 'ka_link'];

export const QUICK_ACTIONS = ['activities', 'schedule', 'attendance', 'communication', 'reports', 'requisitions', 'members', 'popup', 'ka_link'] as const;
export type QuickActionKey = (typeof QUICK_ACTIONS)[number];

export const STAT_METRICS = ['people', 'leaders', 'upcoming', 'attendance', 'shifts', 'pending', 'reports_due', 'announcements'] as const;
export type StatMetric = (typeof STAT_METRICS)[number];

/** Embeds are only these providers, shown in a sandboxed frame. Nothing else is ever framed. */
export const EMBED_PROVIDERS = ['youtube', 'google_calendar', 'google_maps', 'google_drive', 'vimeo', 'spotify'] as const;
export type EmbedProvider = (typeof EMBED_PROVIDERS)[number];

export type ChecklistItem = { id: string; text: string; done: boolean };
export type LinkItem = { label: string; url: string };

export type WidgetConfig = {
  /** text */
  body?: string;
  /** checklist */
  items?: ChecklistItem[];
  /** resources, quick_actions (extra links) */
  links?: LinkItem[];
  /** quick_actions */
  actions?: QuickActionKey[];
  /** stats */
  metrics?: StatMetric[];
  /** scripture */
  text?: string;
  reference?: string;
  /** members, announcements, upcoming, schedule: how many to list */
  limit?: number;
  /** embed */
  url?: string;
  height?: number;
};

export type WorkspaceWidget = {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  /** Custom heading; empty = the widget's usual name. */
  title?: string;
  description?: string;
  icon?: string;
  style?: WidgetStyle;
  hidden?: boolean;
  view: ViewAudience;
  edit: EditAudience;
  config: WidgetConfig;
};

export type WorkspaceSection = { id: string; title?: string; hidden?: boolean; widgets: WorkspaceWidget[] };

export const BANNER_PRESETS = ['sunrise', 'sky', 'forest', 'department', 'gold'] as const;
export type BannerPreset = (typeof BANNER_PRESETS)[number];
export type WorkspaceBanner = { kind: 'preset'; preset: BannerPreset } | { kind: 'upload'; path: string };

/** Accent colours with enough contrast for white text (WCAG AA, 4.5:1). '' = the department's colour. */
export const ACCENTS = ['', '#0f3d2c', '#7a5c1e', '#7a1f3d', '#22577a', '#5b3a8c', '#1f6f5c', '#3d5a40', '#4a4e69'] as const;

export type WorkspaceTheme = {
  title?: string;
  subtitle?: string;
  icon?: string;
  accent: string;
  banner: WorkspaceBanner;
  bannerPosition: 'top' | 'center' | 'bottom';
  cardStyle: CardStyle;
  background: 'warm' | 'white' | 'tint';
  spacing: 'compact' | 'comfortable' | 'spacious';
  sectionStyle: 'plain' | 'titled' | 'divided';
};

export type WorkspaceConfig = {
  schema: typeof WORKSPACE_SCHEMA;
  tabs: WorkspaceTab[];
  theme: WorkspaceTheme;
  sections: WorkspaceSection[];
};

export const WORKSPACE_LIMITS = {
  sections: 12,
  widgets: 40,
  sectionTitle: 60,
  title: 60,
  description: 200,
  subtitle: 120,
  body: 4000,
  items: 40,
  itemText: 200,
  links: 12,
  label: 60,
  url: 500,
  text: 1000,
  reference: 80,
  tabLabel: 24,
  templateName: 60,
  templateDescription: 200,
} as const;

/** Icons a workspace may use (lucide names; the client keeps the same list). */
export const WORKSPACE_ICONS = [
  'Users', 'HandHeart', 'Heart', 'Music', 'Baby', 'Sparkles', 'Shield', 'Megaphone', 'Landmark', 'ClipboardList',
  'Clapperboard', 'DoorOpen', 'BookOpen', 'Church', 'Mic', 'Lightbulb', 'Camera', 'Globe', 'Wrench', 'Building2',
  'Sun', 'Flame', 'Star', 'Target', 'Crown', 'Calendar', 'FileText', 'Link2', 'CheckSquare', 'BarChart3',
  'Zap', 'Bell', 'Folder', 'ShieldCheck', 'Utensils', 'Car', 'GraduationCap', 'Coins',
] as const;

const ID = /^[a-z0-9_-]{1,40}$/i;
const HTTPS = /^https:\/\/[^\s<>"'`]+$/i;
const BANNER_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/i;

/* ---------------------------------------------------------------- embeds */

/**
 * The only URLs that may be framed, rewritten to the provider's embed address.
 * Returns null for anything else (no arbitrary HTML or script ever reaches the page).
 */
export function embedSrc(raw: string | undefined | null): { provider: EmbedProvider; src: string } | null {
  if (!raw || typeof raw !== 'string' || raw.length > WORKSPACE_LIMITS.url) return null;
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be' || host === 'www.youtube-nocookie.com') {
    let vid = '';
    if (host === 'youtu.be') vid = u.pathname.slice(1);
    else if (u.pathname === '/watch') vid = u.searchParams.get('v') || '';
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
      vid = m ? m[1] : '';
    }
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(vid)) return null;
    return { provider: 'youtube', src: `https://www.youtube-nocookie.com/embed/${vid}` };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/(\d{5,12})/);
    if (!m) return null;
    return { provider: 'vimeo', src: `https://player.vimeo.com/video/${m[1]}` };
  }
  if (host === 'open.spotify.com') {
    const m = u.pathname.match(/^\/(?:embed\/)?(playlist|album|track|episode|show)\/([A-Za-z0-9]{10,40})/);
    if (!m) return null;
    return { provider: 'spotify', src: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  }
  if (host === 'calendar.google.com' && u.pathname.startsWith('/calendar/')) {
    const src = u.searchParams.get('src') || u.searchParams.get('cid');
    if (!src || !/^[A-Za-z0-9._%+@-]{3,200}$/.test(src)) return null;
    const ctz = u.searchParams.get('ctz') || 'Africa/Kampala';
    if (!/^[A-Za-z_]+\/[A-Za-z_]+$/.test(ctz)) return null;
    return { provider: 'google_calendar', src: `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(src)}&ctz=${encodeURIComponent(ctz)}` };
  }
  if ((host === 'www.google.com' || host === 'maps.google.com') && u.pathname.startsWith('/maps/embed')) {
    const pb = u.searchParams.get('pb');
    if (!pb || pb.length > 400 || !/^[A-Za-z0-9!._%:-]+$/.test(pb)) return null;
    return { provider: 'google_maps', src: `https://www.google.com/maps/embed?pb=${pb}` };
  }
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    const m = u.pathname.match(/^\/(file|document|spreadsheets|presentation|forms)\/d\/(e\/)?([A-Za-z0-9_-]{10,120})/);
    if (!m) return null;
    const [, kind, pub, fid] = m;
    if (kind === 'file') return { provider: 'google_drive', src: `https://drive.google.com/file/d/${fid}/preview` };
    if (kind === 'forms') return { provider: 'google_drive', src: `https://docs.google.com/forms/d/${pub ? 'e/' : ''}${fid}/viewform?embedded=true` };
    return { provider: 'google_drive', src: `https://docs.google.com/${kind}/d/${pub ? 'e/' : ''}${fid}/${pub ? 'pubhtml' : 'preview'}` };
  }
  return null;
}

/* ------------------------------------------------------------ validation */

function str(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  const t = v.replace(/\u0000/g, '').trim();
  return t.length > max ? null : t;
}

function oneOf<T extends string>(v: unknown, list: readonly T[], fallback: T, strict: boolean): T | null {
  if ((list as readonly string[]).includes(v as string)) return v as T;
  if (v === undefined) return fallback;
  return strict ? null : fallback;
}

function cleanLinks(raw: unknown, strict: boolean): LinkItem[] | null {
  const list = Array.isArray(raw) ? raw : [];
  if (list.length > WORKSPACE_LIMITS.links && strict) return null;
  const out: LinkItem[] = [];
  for (const l of list.slice(0, WORKSPACE_LIMITS.links)) {
    const label = str((l as any)?.label, WORKSPACE_LIMITS.label);
    const url = str((l as any)?.url, WORKSPACE_LIMITS.url);
    if (label === null || url === null) { if (strict) return null; continue; }
    if (!label && !url) continue;
    if (!label || !url || !HTTPS.test(url)) { if (strict) return null; continue; }
    out.push({ label, url });
  }
  return out;
}

/** A widget's config, keeping only the fields its type uses. */
function cleanConfig(type: WidgetType, raw: unknown, strict: boolean): WidgetConfig | null {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: WidgetConfig = {};
  const limit = (max: number, def: number) => {
    if (c.limit === undefined) return def;
    const n = Number(c.limit);
    if (!Number.isInteger(n) || n < 1 || n > max) return strict ? null : def;
    return n;
  };
  switch (type) {
    case 'text': {
      const body = str(c.body, WORKSPACE_LIMITS.body);
      if (body === null) return strict ? null : out;
      if (body) out.body = body;
      return out;
    }
    case 'checklist': {
      const list = Array.isArray(c.items) ? c.items : [];
      if (list.length > WORKSPACE_LIMITS.items && strict) return null;
      const ids = new Set<string>();
      const items: ChecklistItem[] = [];
      for (const it of list.slice(0, WORKSPACE_LIMITS.items)) {
        const text = str((it as any)?.text, WORKSPACE_LIMITS.itemText);
        const id = (it as any)?.id;
        if (text === null || typeof id !== 'string' || !ID.test(id) || ids.has(id)) { if (strict) return null; continue; }
        if (!text) continue;
        ids.add(id);
        items.push({ id, text, done: (it as any)?.done === true });
      }
      out.items = items;
      return out;
    }
    case 'resources': {
      const links = cleanLinks(c.links, strict);
      if (!links) return null;
      out.links = links;
      return out;
    }
    case 'quick_actions': {
      const acts = Array.isArray(c.actions) ? c.actions : [];
      const actions = [...new Set(acts.filter((a): a is QuickActionKey => (QUICK_ACTIONS as readonly string[]).includes(a as string)))];
      if (strict && actions.length !== new Set(acts).size) return null;
      const links = cleanLinks(c.links, strict);
      if (!links) return null;
      if (actions.length + links.length > 8 && strict) return null;
      out.actions = actions.slice(0, 8);
      out.links = links.slice(0, Math.max(0, 8 - out.actions.length));
      return out;
    }
    case 'stats': {
      const raw2 = Array.isArray(c.metrics) ? c.metrics : [];
      const metrics = [...new Set(raw2.filter((m): m is StatMetric => (STAT_METRICS as readonly string[]).includes(m as string)))];
      if (strict && metrics.length !== new Set(raw2).size) return null;
      out.metrics = metrics.slice(0, 6);
      return out;
    }
    case 'scripture': {
      const text = str(c.text, WORKSPACE_LIMITS.text);
      const reference = str(c.reference, WORKSPACE_LIMITS.reference);
      if ((text === null || reference === null) && strict) return null;
      if (text) out.text = text;
      if (reference) out.reference = reference;
      return out;
    }
    case 'members':
    case 'announcements':
    case 'upcoming':
    case 'schedule': {
      const n = limit(20, type === 'members' ? 8 : 3);
      if (n === null) return null;
      out.limit = n;
      return out;
    }
    case 'embed': {
      const url = str(c.url, WORKSPACE_LIMITS.url);
      if (url === null) return strict ? null : out;
      if (url && !embedSrc(url)) return strict ? null : out;
      if (url) out.url = url;
      const h = c.height === undefined ? 360 : Number(c.height);
      if (!Number.isInteger(h) || h < 200 || h > 900) { if (strict) return null; out.height = 360; } else out.height = h;
      return out;
    }
    default:
      return out;
  }
}

function cleanWidget(raw: unknown, strict: boolean, ids: Set<string>, singles: Set<string>): WorkspaceWidget | null | 'skip' {
  const w = raw as Record<string, unknown>;
  const fail = strict ? null : 'skip';
  if (!w || typeof w !== 'object') return fail;
  const type = w.type as WidgetType;
  if (!(WIDGET_TYPES as readonly string[]).includes(type)) return fail;
  if (SINGLE_WIDGETS.includes(type)) {
    if (singles.has(type)) return fail;
    singles.add(type);
  }
  const id = typeof w.id === 'string' && ID.test(w.id) && !ids.has(w.id) ? w.id : null;
  if (!id) return fail;
  ids.add(id);
  const size = oneOf(w.size, WIDGET_SIZES, 'half', strict);
  const view = oneOf(w.view, VIEW_AUDIENCES, 'everyone', strict);
  const edit = oneOf(w.edit, EDIT_AUDIENCES, 'customizers', strict);
  const style = w.style === undefined ? undefined : oneOf(w.style, [...CARD_STYLES, 'accent'] as const, 'default', strict);
  const title = str(w.title, WORKSPACE_LIMITS.title);
  const description = str(w.description, WORKSPACE_LIMITS.description);
  const icon = w.icon === undefined || w.icon === '' ? '' : (WORKSPACE_ICONS as readonly string[]).includes(w.icon as string) ? (w.icon as string) : null;
  if (!size || !view || !edit || style === null || title === null || description === null || icon === null) {
    if (strict) return null;
  }
  const config = cleanConfig(type, w.config, strict);
  if (!config) return fail;
  const out: WorkspaceWidget = { id, type, size: size || 'half', view: view || 'everyone', edit: CONTENT_WIDGETS.includes(type) ? edit || 'customizers' : 'customizers', config };
  if (title) out.title = title;
  if (description) out.description = description;
  if (icon) out.icon = icon;
  if (style) out.style = style;
  if (w.hidden === true) out.hidden = true;
  return out;
}

function cleanTheme(raw: unknown, strict: boolean, departmentId?: string): WorkspaceTheme | null {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = defaultTheme();
  const title = str(t.title, WORKSPACE_LIMITS.title);
  const subtitle = str(t.subtitle, WORKSPACE_LIMITS.subtitle);
  const icon = t.icon === undefined || t.icon === '' ? '' : (WORKSPACE_ICONS as readonly string[]).includes(t.icon as string) ? (t.icon as string) : null;
  const accent = t.accent === undefined ? '' : typeof t.accent === 'string' && (ACCENTS as readonly string[]).includes(t.accent.toLowerCase()) ? t.accent.toLowerCase() : null;
  let banner: WorkspaceBanner | null = base.banner;
  const b = t.banner as Record<string, unknown> | undefined;
  if (b !== undefined) {
    if (b && b.kind === 'preset' && (BANNER_PRESETS as readonly string[]).includes(b.preset as string)) banner = { kind: 'preset', preset: b.preset as BannerPreset };
    // An uploaded banner must live in this department's own folder.
    else if (b && b.kind === 'upload' && typeof b.path === 'string' && BANNER_PATH.test(b.path) && (!departmentId || b.path.startsWith(`${departmentId}/`))) banner = { kind: 'upload', path: b.path };
    else banner = null;
  }
  const bannerPosition = oneOf(t.bannerPosition, ['top', 'center', 'bottom'] as const, base.bannerPosition, strict);
  const cardStyle = oneOf(t.cardStyle, CARD_STYLES, base.cardStyle, strict);
  const background = oneOf(t.background, ['warm', 'white', 'tint'] as const, base.background, strict);
  const spacing = oneOf(t.spacing, ['compact', 'comfortable', 'spacious'] as const, base.spacing, strict);
  const sectionStyle = oneOf(t.sectionStyle, ['plain', 'titled', 'divided'] as const, base.sectionStyle, strict);
  if (strict && (title === null || subtitle === null || icon === null || accent === null || !banner || !bannerPosition || !cardStyle || !background || !spacing || !sectionStyle)) return null;
  const out: WorkspaceTheme = {
    accent: accent || '',
    banner: banner || base.banner,
    bannerPosition: bannerPosition || base.bannerPosition,
    cardStyle: cardStyle || base.cardStyle,
    background: background || base.background,
    spacing: spacing || base.spacing,
    sectionStyle: sectionStyle || base.sectionStyle,
  };
  if (title) out.title = title;
  if (subtitle) out.subtitle = subtitle;
  if (icon) out.icon = icon;
  return out;
}

function cleanTabs(raw: unknown, strict: boolean): WorkspaceTab[] | null {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const out: WorkspaceTab[] = [];
  for (const t of list) {
    const key = (t as any)?.key;
    if (!(WORKSPACE_TABS as readonly string[]).includes(key) || seen.has(key)) { if (strict) return null; continue; }
    seen.add(key);
    const label = str((t as any)?.label, WORKSPACE_LIMITS.tabLabel);
    if (label === null) { if (strict) return null; }
    const tab: WorkspaceTab = { key };
    if (label) tab.label = label;
    if ((t as any)?.hidden === true && !TABS_ALWAYS_SHOWN.includes(key)) tab.hidden = true;
    out.push(tab);
  }
  // Tabs a client left out (or that are new) keep their place at the end.
  for (const key of WORKSPACE_TABS) if (!seen.has(key)) out.push({ key });
  return out;
}

/**
 * Validate a workspace sent by a client (strict: null if anything is wrong), or tidy one read
 * from the database (lenient: drops what it does not understand).
 */
export function cleanWorkspace(input: unknown, strict = true, departmentId?: string): WorkspaceConfig | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const c = input as Record<string, unknown>;
  if (strict && c.schema !== WORKSPACE_SCHEMA) return null;
  const tabs = cleanTabs(c.tabs, strict);
  const theme = cleanTheme(c.theme, strict, departmentId);
  if (!tabs || !theme) return null;
  const rawSections = Array.isArray(c.sections) ? c.sections : null;
  if (!rawSections) return strict ? null : { schema: WORKSPACE_SCHEMA, tabs, theme, sections: [] };
  if (rawSections.length > WORKSPACE_LIMITS.sections && strict) return null;
  const ids = new Set<string>();
  const singles = new Set<string>();
  const sectionIds = new Set<string>();
  const sections: WorkspaceSection[] = [];
  let count = 0;
  for (const s of rawSections.slice(0, WORKSPACE_LIMITS.sections)) {
    const sec = s as Record<string, unknown>;
    const id = typeof sec?.id === 'string' && ID.test(sec.id) && !sectionIds.has(sec.id) ? sec.id : null;
    const title = str(sec?.title, WORKSPACE_LIMITS.sectionTitle);
    if (!id || title === null || !Array.isArray(sec.widgets)) { if (strict) return null; continue; }
    sectionIds.add(id);
    const widgets: WorkspaceWidget[] = [];
    for (const rw of sec.widgets) {
      if (count >= WORKSPACE_LIMITS.widgets) { if (strict) return null; break; }
      const w = cleanWidget(rw, strict, ids, singles);
      if (w === null) return null;
      if (w === 'skip') continue;
      widgets.push(w);
      count += 1;
    }
    const section: WorkspaceSection = { id, widgets };
    if (title) section.title = title;
    if (sec.hidden === true) section.hidden = true;
    sections.push(section);
  }
  return { schema: WORKSPACE_SCHEMA, tabs, theme, sections };
}

/* -------------------------------------------------------------- viewers */

export type WorkspaceViewer = {
  /** Holds the department's "Customize workspace" right (or is a church admin). */
  canCustomize: boolean;
  isMember: boolean;
  /** Head, Assistant Head, Secretary, Treasurer, or church leadership. */
  isLeader: boolean;
  /** Head or Assistant Head of this department, or church leadership. */
  isHead: boolean;
};

export function canViewWidget(w: Pick<WorkspaceWidget, 'view' | 'hidden'>, v: WorkspaceViewer): boolean {
  if (v.canCustomize) return true;
  if (w.hidden) return false;
  if (w.view === 'heads') return v.isHead;
  if (w.view === 'leaders') return v.isLeader || v.isHead;
  if (w.view === 'members') return v.isMember || v.isLeader || v.isHead;
  return true;
}

/** May this viewer change this widget's content in place? */
export function canEditWidget(w: Pick<WorkspaceWidget, 'type' | 'edit' | 'view' | 'hidden'>, v: WorkspaceViewer): boolean {
  if (!CONTENT_WIDGETS.includes(w.type)) return false;
  if (v.canCustomize) return true;
  if (!canViewWidget(w, v)) return false;
  if (w.edit === 'members') return v.isMember || v.isLeader || v.isHead;
  if (w.edit === 'leaders') return v.isLeader || v.isHead;
  return false;
}

/** The workspace a viewer is sent: hidden and restricted widgets never leave the server for them. */
export function workspaceForViewer(config: WorkspaceConfig, v: WorkspaceViewer): WorkspaceConfig {
  if (v.canCustomize) return config;
  return {
    ...config,
    sections: config.sections
      .filter((s) => !s.hidden)
      .map((s) => ({ ...s, widgets: s.widgets.filter((w) => canViewWidget(w, v)) }))
      .filter((s) => s.widgets.length > 0),
  };
}

/** Find a widget anywhere in a workspace. */
export function findWidget(config: WorkspaceConfig, id: string): WorkspaceWidget | null {
  for (const s of config.sections) for (const w of s.widgets) if (w.id === id) return w;
  return null;
}

/**
 * Change one content widget in place (checklist ticks, text, links, verse) — used by editors who
 * do not hold Customize. Only the content fields of that widget change; layout and access never do.
 */
export function patchWidgetContent(config: WorkspaceConfig, id: string, patch: unknown): WorkspaceConfig | null {
  const w = findWidget(config, id);
  if (!w || !CONTENT_WIDGETS.includes(w.type)) return null;
  const p = (patch && typeof patch === 'object' ? patch : {}) as Record<string, unknown>;
  const allowed: Record<string, string[]> = { text: ['body'], checklist: ['items'], resources: ['links'], scripture: ['text', 'reference'] };
  const keys = Object.keys(p);
  if (!keys.length || keys.some((k) => !allowed[w.type].includes(k))) return null;
  const nextConfig = cleanConfig(w.type, { ...w.config, ...p }, true);
  if (!nextConfig) return null;
  return {
    ...config,
    sections: config.sections.map((s) => ({ ...s, widgets: s.widgets.map((x) => (x.id === id ? { ...x, config: nextConfig } : x)) })),
  };
}

/* ------------------------------------------------------------ defaults */

export function defaultTheme(): WorkspaceTheme {
  return { accent: '', banner: { kind: 'preset', preset: 'sunrise' }, bannerPosition: 'center', cardStyle: 'default', background: 'warm', spacing: 'comfortable', sectionStyle: 'plain' };
}

export function defaultTabs(): WorkspaceTab[] {
  return WORKSPACE_TABS.map((key) => ({ key }));
}

let seq = 0;
export function newId(prefix: string): string {
  seq = (seq + 1) % 1000;
  return `${prefix.replace(/_/g, '-').slice(0, 20)}-${Math.random().toString(36).slice(2, 8)}${seq}`;
}

export function widget(type: WidgetType, size: WidgetSize, extra: Partial<WorkspaceWidget> = {}): WorkspaceWidget {
  return { id: newId(type), type, size, view: 'everyone', edit: 'customizers', config: defaultConfig(type), ...extra };
}

export function defaultConfig(type: WidgetType): WidgetConfig {
  switch (type) {
    case 'quick_actions': return { actions: ['activities', 'schedule', 'communication', 'reports'], links: [] };
    case 'stats': return { metrics: ['people', 'leaders', 'upcoming', 'shifts'] };
    case 'checklist': return { items: [] };
    case 'resources': return { links: [] };
    case 'members': return { limit: 8 };
    case 'announcements':
    case 'upcoming':
    case 'schedule': return { limit: 3 };
    case 'embed': return { height: 360 };
    default: return {};
  }
}

/** Old Overview sidebar widgets (Dec 10) carried into the workspace, keeping their content and audience. */
function fromSidebar(sw: SidebarWidget): WorkspaceWidget | null {
  const view: ViewAudience = sw.visibility === 'leaders' ? 'leaders' : sw.visibility === 'members' ? 'members' : 'everyone';
  const base = { title: sw.title, view, hidden: sw.hidden } as Partial<WorkspaceWidget>;
  switch (sw.type) {
    case 'coming_up': return widget('upcoming', 'third', base);
    case 'team_rota': return widget('schedule', 'third', base);
    case 'at_a_glance': return widget('stats', 'third', base);
    case 'core_values': return widget('core_values', 'third', base);
    case 'leadership': return widget('leadership', 'third', base);
    case 'scripture': return widget('scripture', 'third', { ...base, config: { text: sw.text, reference: sw.reference } });
    case 'quick_links': return widget('resources', 'third', { ...base, config: { links: (sw.links || []).filter((l) => HTTPS.test(l.url)) } });
    case 'note': return widget('text', 'third', { ...base, config: { body: sw.text } });
    default: return null;
  }
}

/**
 * The workspace a department starts with: built from its own mission, values and leadership,
 * and from its old Overview sidebar if it had customised one. Every department (including new
 * ones) gets this automatically until a leader publishes their own.
 */
export function defaultWorkspace(sidebar?: unknown): WorkspaceConfig {
  const main: WorkspaceWidget[] = [
    widget('mission', 'half', { icon: 'Target' }),
    widget('quick_actions', 'half', { style: 'accent', view: 'members' }),
    widget('responsibilities', 'third'),
    widget('accountability', 'third'),
    widget('core_values', 'third'),
  ];
  const side: WorkspaceWidget[] = [];
  const saved = sidebar == null ? null : cleanSidebar(sidebar, false);
  if (saved && saved.length) {
    const seen = new Set<string>();
    for (const sw of saved) {
      const w = fromSidebar(sw);
      if (!w) continue;
      if (SINGLE_WIDGETS.includes(w.type)) {
        if (seen.has(w.type)) continue;
        seen.add(w.type);
        // The old sidebar's Core values replaces the default one (keeps its title and audience).
        const i = main.findIndex((m) => m.type === w.type);
        if (i >= 0) main.splice(i, 1);
      }
      side.push(w);
    }
    if (!seen.has('leadership')) side.push(widget('leadership', 'third'));
  } else {
    side.push(widget('leadership', 'third'), widget('upcoming', 'third'), widget('schedule', 'third', { view: 'members' }));
  }
  side.push(widget('ka_link', 'third', { view: 'members' }), widget('announcements', 'third', { view: 'members' }));
  // Stable ids, so the default workspace is the same on every load (content edits can find their card).
  let n = 0;
  const stable = (list: WorkspaceWidget[]) => list.map((w) => ({ ...w, id: `${w.type.replace(/_/g, '-')}-d${(n += 1)}` }));
  return {
    schema: WORKSPACE_SCHEMA,
    tabs: defaultTabs(),
    theme: defaultTheme(),
    sections: [
      { id: 'main', widgets: stable(main) },
      { id: 'more', title: 'Team & updates', widgets: stable(side) },
    ],
  };
}

/** An empty workspace with one section, for "Start blank". */
export function blankWorkspace(): WorkspaceConfig {
  return { schema: WORKSPACE_SCHEMA, tabs: defaultTabs(), theme: defaultTheme(), sections: [{ id: newId('section'), widgets: [] }] };
}

/**
 * What a template keeps: layout, sizes, styles, titles and typed text. It never keeps who may see
 * or edit a widget (reset to the safe defaults), ticked checklist items, uploaded banners, or any
 * department record (data widgets always read the department they are placed in).
 */
export function templateFrom(config: WorkspaceConfig): WorkspaceConfig {
  return {
    schema: WORKSPACE_SCHEMA,
    tabs: config.tabs.map((t) => ({ ...t })),
    theme: { ...config.theme, title: undefined, subtitle: undefined, icon: undefined, banner: config.theme.banner.kind === 'upload' ? { kind: 'preset', preset: 'sunrise' } : config.theme.banner },
    sections: config.sections.map((s) => ({
      id: s.id,
      ...(s.title ? { title: s.title } : {}),
      widgets: s.widgets.filter((w) => !w.hidden).map((w) => ({
        ...w,
        id: newId(w.type),
        view: (w.type === 'quick_actions' || w.type === 'schedule' || w.type === 'ka_link' || w.type === 'announcements') ? 'members' : 'everyone',
        edit: 'customizers',
        hidden: undefined,
        config: w.type === 'checklist' ? { items: (w.config.items || []).map((i) => ({ ...i, id: newId('item'), done: false })) } : { ...w.config },
      })),
    })),
  };
}

/** Fresh ids for every section and widget (copies must never share ids with the original). */
export function withFreshIds(config: WorkspaceConfig): WorkspaceConfig {
  return { ...config, sections: config.sections.map((s) => ({ ...s, id: newId('section'), widgets: s.widgets.map((w) => ({ ...w, id: newId(w.type) })) })) };
}

/* ------------------------------------------------------------ templates */

export type BuiltInTemplate = { key: string; name: string; description: string; build: () => WorkspaceConfig };

const verse = (text: string, reference: string) => widget('scripture', 'third', { config: { text, reference } });

// Verses are from the King James Version (public domain); departments can change them.
export const BUILT_IN_TEMPLATES: BuiltInTemplate[] = [
  { key: 'standard', name: 'Standard', description: 'Mission, quick actions, duties, values, leadership and what’s coming up', build: () => defaultWorkspace(null) },
  {
    key: 'prayer', name: 'Prayer ministry', description: 'Prayer watches, a theme verse and the team on duty',
    build: () => {
      const c = defaultWorkspace(null);
      c.sections[1].widgets.unshift(verse('And I sought for a man among them, that should make up the hedge, and stand in the gap before me for the land.', 'Ezekiel 22:30 (KJV)'));
      c.sections[1].widgets.find((w) => w.type === 'schedule')!.title = 'Prayer watches';
      return c;
    },
  },
  {
    key: 'operations', name: 'Service team', description: 'Rota first, with a preparation checklist — for ushers, media, sound and hospitality',
    build: () => ({
      ...defaultWorkspace(null),
      sections: [
        { id: 'main', widgets: [widget('schedule', 'two_thirds', { title: 'On duty', config: { limit: 5 } }), widget('quick_actions', 'third', { style: 'accent', view: 'members' }), widget('checklist', 'half', { title: 'Service preparation', view: 'members', edit: 'members' }), widget('stats', 'half', { view: 'members' })] },
        { id: 'more', title: 'About the team', widgets: [widget('mission', 'third'), widget('responsibilities', 'third'), widget('leadership', 'third'), widget('resources', 'third', { title: 'Resources', view: 'members' }), widget('ka_link', 'third', { view: 'members' }), widget('announcements', 'third', { view: 'members' })] },
      ],
    }),
  },
  {
    key: 'admin', name: 'Administration', description: 'Approvals, reports and documents for offices that run the church',
    build: () => ({
      ...defaultWorkspace(null),
      sections: [
        { id: 'main', widgets: [widget('approvals', 'two_thirds', { view: 'leaders' }), widget('quick_actions', 'third', { style: 'accent', view: 'members' }), widget('reports', 'half', { view: 'leaders' }), widget('resources', 'half', { title: 'Documents', view: 'members' }), widget('checklist', 'half', { title: 'Office tasks', view: 'members', edit: 'leaders' }), widget('stats', 'half', { view: 'leaders', config: { metrics: ['people', 'pending', 'reports_due', 'upcoming'] } })] },
        { id: 'more', title: 'About the office', widgets: [widget('mission', 'third'), widget('responsibilities', 'third'), widget('leadership', 'third')] },
      ],
    }),
  },
  { key: 'blank', name: 'Blank', description: 'An empty page — add your own widgets', build: blankWorkspace },
];

