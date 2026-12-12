/**
 * Department Workspaces — client helpers (Dec 12 2026). Rules and validation live in
 * api/_utils/departments/workspace.ts, shared with the server.
 */
import {
  BarChart3,
  BookOpen,
  Baby,
  Bell,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Camera,
  Car,
  CheckSquare,
  Church,
  ClipboardCheck,
  ClipboardList,
  Clapperboard,
  Code2,
  Coins,
  Crown,
  DoorOpen,
  FileText,
  Flame,
  Folder,
  FolderOpen,
  Globe,
  GraduationCap,
  HandHeart,
  Heart,
  Landmark,
  Lightbulb,
  Link2,
  ListChecks,
  Megaphone,
  Mic,
  Music,
  Phone,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Target,
  Type,
  UserPlus,
  Users,
  Utensils,
  Wallet,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  SINGLE_WIDGETS,
  defaultConfig,
  newId,
  type EditAudience,
  type QuickActionKey,
  type StatMetric,
  type ViewAudience,
  type WidgetSize,
  type WidgetType,
  type WorkspaceConfig,
  type WorkspaceSection,
  type WorkspaceTheme,
  type WorkspaceWidget,
} from '../api/_utils/departments/workspace';

export * from '../api/_utils/departments/workspace';

export type WorkspacePayload = {
  ready: boolean;
  isDefault: boolean;
  canCustomize: boolean;
  config: WorkspaceConfig;
  version: number;
  publishedAt: string | null;
  publishedByName: string | null;
  draft?: { config: WorkspaceConfig; version: number; updatedAt: string | null; updatedByName: string | null } | null;
  draftVersion?: number;
};

export type WidgetGroup = 'About' | 'People' | 'Activity' | 'Tools';
export const WIDGET_GROUPS: WidgetGroup[] = ['About', 'People', 'Activity', 'Tools'];

export const WIDGET_INFO: Record<WidgetType, { name: string; blurb: string; group: WidgetGroup; icon: LucideIcon; size: WidgetSize; view?: ViewAudience }> = {
  text: { name: 'Text / info', blurb: 'Headings and notes you write', group: 'About', icon: Type, size: 'half' },
  mission: { name: 'Mission & vision', blurb: 'The department’s mission', group: 'About', icon: Target, size: 'half' },
  responsibilities: { name: 'Responsibilities', blurb: 'What the department does', group: 'About', icon: ClipboardCheck, size: 'third' },
  accountability: { name: 'Accountability', blurb: 'What it reports and keeps', group: 'About', icon: ShieldCheck, size: 'third' },
  core_values: { name: 'Core values', blurb: 'Values as chips', group: 'About', icon: Crown, size: 'third' },
  scripture: { name: 'Scripture focus', blurb: 'A theme verse', group: 'About', icon: BookOpen, size: 'third' },
  leadership: { name: 'Leadership', blurb: 'Head, assistant, secretary, treasurer', group: 'People', icon: Users, size: 'third' },
  members: { name: 'Members', blurb: 'People in the department', group: 'People', icon: Users, size: 'third', view: 'members' },
  ka_link: { name: 'Ka Link room', blurb: 'The department’s private room and calls', group: 'People', icon: Phone, size: 'third', view: 'members' },
  schedule: { name: 'Schedule / rota', blurb: 'Next shifts and who is serving', group: 'Activity', icon: CalendarDays, size: 'third', view: 'members' },
  upcoming: { name: 'Upcoming activities', blurb: 'Next approved activities', group: 'Activity', icon: Calendar, size: 'third' },
  announcements: { name: 'Announcements', blurb: 'Latest department announcements', group: 'Activity', icon: Megaphone, size: 'third', view: 'members' },
  approvals: { name: 'Approvals', blurb: 'Activities and requisitions waiting', group: 'Activity', icon: CheckSquare, size: 'half', view: 'leaders' },
  reports: { name: 'Reports', blurb: 'Latest department reports', group: 'Activity', icon: BarChart3, size: 'half', view: 'leaders' },
  quick_actions: { name: 'Quick actions', blurb: 'Buttons to the things you do most', group: 'Tools', icon: Zap, size: 'half', view: 'members' },
  stats: { name: 'Stats / counters', blurb: 'Live counts from the department', group: 'Tools', icon: BarChart3, size: 'third' },
  checklist: { name: 'Tasks / checklist', blurb: 'A list people can tick off', group: 'Tools', icon: ListChecks, size: 'third', view: 'members' },
  resources: { name: 'Resources / links', blurb: 'Documents, folders and forms', group: 'Tools', icon: FolderOpen, size: 'third' },
  embed: { name: 'Embed', blurb: 'YouTube, Vimeo, Spotify, Google Calendar, Maps or Drive', group: 'Tools', icon: Code2, size: 'half' },
};

export const SIZE_LABELS: Record<WidgetSize, string> = { full: 'Full width', two_thirds: 'Two thirds', half: 'Half', third: 'One third' };
export const VIEW_LABELS: Record<ViewAudience, string> = { everyone: 'Everyone in the church', members: 'Department members', leaders: 'Department leaders', heads: 'Head & Assistant Head' };
export const EDIT_LABELS: Record<EditAudience, string> = { customizers: 'Only people who customize', leaders: 'Department leaders', members: 'Every department member' };

export const ACTION_INFO: Record<QuickActionKey, { label: string; icon: LucideIcon; tab?: string }> = {
  activities: { label: 'Plan activity', icon: CalendarDays, tab: 'activities' },
  schedule: { label: 'Team rota', icon: Calendar, tab: 'schedule' },
  attendance: { label: 'Take attendance', icon: CalendarCheck, tab: 'attendance' },
  communication: { label: 'Share update', icon: Send, tab: 'communication' },
  reports: { label: 'Submit report', icon: BarChart3, tab: 'reports' },
  requisitions: { label: 'Request money', icon: Wallet, tab: 'requisitions' },
  members: { label: 'Add member', icon: UserPlus, tab: 'members' },
  popup: { label: 'Pop-up alert', icon: Bell },
  ka_link: { label: 'Open Ka Link', icon: Phone },
};

export const METRIC_LABELS: Record<StatMetric, string> = {
  people: 'People',
  leaders: 'Leaders',
  upcoming: 'Upcoming activities',
  attendance: 'Attendance',
  shifts: 'Shifts this week',
  pending: 'Waiting approval',
  reports_due: 'Reports in review',
  announcements: 'Announcements',
};

export const ICONS: Record<string, LucideIcon> = {
  Users, HandHeart, Heart, Music, Baby, Sparkles, Shield, Megaphone, Landmark, ClipboardList, Clapperboard, DoorOpen, BookOpen, Church,
  Mic, Lightbulb, Camera, Globe, Wrench, Building2, Sun, Flame, Star, Target, Crown, Calendar, FileText, Link2, CheckSquare, BarChart3,
  Zap, Bell, Folder, ShieldCheck, Utensils, Car, GraduationCap, Coins,
};

export const BANNER_INFO: Record<string, { label: string; image?: string }> = {
  sunrise: { label: 'Sunrise', image: '/images/departments/banner-sunrise.webp' },
  sky: { label: 'Golden sky', image: '/images/departments/banner-sky.webp' },
  forest: { label: 'Forest', image: '/images/departments/banner-forest.webp' },
  department: { label: 'Department colour' },
  gold: { label: 'Gold' },
};

/** Public address of a banner picture, or null for a colour banner. */
export function bannerImage(theme: WorkspaceTheme): string | null {
  if (theme.banner.kind === 'upload') {
    const base = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
    return base ? `${base}/storage/v1/object/public/department-banners/${theme.banner.path}` : null;
  }
  return BANNER_INFO[theme.banner.preset]?.image || null;
}

/* ---------------------------------------------------------- colour helpers */

function luminance(hex: string): number {
  const n = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}
function darken(hex: string, by: number): string {
  const n = hex.replace('#', '');
  return `#${[0, 2, 4].map((i) => Math.max(0, Math.round(parseInt(n.slice(i, i + 2), 16) * (1 - by))).toString(16).padStart(2, '0')).join('')}`;
}
/** The workspace accent: the chosen colour, or the department's own, darkened until white text reads on it (AA). */
export function accentColor(theme: WorkspaceTheme, departmentColor: string): string {
  let c = /^#[0-9a-f]{6}$/i.test(theme.accent) ? theme.accent : /^#[0-9a-f]{6}$/i.test(departmentColor) ? departmentColor : '#0f3d2c';
  for (let i = 0; i < 10 && contrastWithWhite(c) < 4.5; i += 1) c = darken(c, 0.12);
  return c;
}

/* ------------------------------------------------------------ editor ops */

export function widgetName(w: Pick<WorkspaceWidget, 'type' | 'title'>): string {
  return w.title?.trim() || WIDGET_INFO[w.type].name;
}

export function canAddType(config: WorkspaceConfig, type: WidgetType): boolean {
  if (!SINGLE_WIDGETS.includes(type)) return true;
  return !config.sections.some((s) => s.widgets.some((w) => w.type === type));
}

export function makeWidget(type: WidgetType): WorkspaceWidget {
  const info = WIDGET_INFO[type];
  return {
    id: newId(type),
    type,
    size: info.size,
    view: info.view || 'everyone',
    edit: 'customizers',
    ...(type === 'quick_actions' ? { style: 'accent' as const } : {}),
    config: defaultConfig(type),
  };
}

function mapSections(config: WorkspaceConfig, fn: (s: WorkspaceSection) => WorkspaceSection): WorkspaceConfig {
  return { ...config, sections: config.sections.map(fn) };
}

export function locate(config: WorkspaceConfig, widgetId: string): { section: number; index: number } | null {
  for (let s = 0; s < config.sections.length; s += 1) {
    const i = config.sections[s].widgets.findIndex((w) => w.id === widgetId);
    if (i >= 0) return { section: s, index: i };
  }
  return null;
}

export function addWidget(config: WorkspaceConfig, type: WidgetType, sectionId?: string, index?: number): { config: WorkspaceConfig; id: string } | null {
  if (!canAddType(config, type)) return null;
  const w = makeWidget(type);
  const target = sectionId || config.sections[0]?.id;
  if (!target) {
    return { config: { ...config, sections: [{ id: newId('section'), widgets: [w] }] }, id: w.id };
  }
  return {
    config: mapSections(config, (s) => {
      if (s.id !== target) return s;
      const widgets = [...s.widgets];
      widgets.splice(index === undefined ? widgets.length : Math.max(0, Math.min(index, widgets.length)), 0, w);
      return { ...s, widgets };
    }),
    id: w.id,
  };
}

export function updateWidget(config: WorkspaceConfig, id: string, patch: Partial<WorkspaceWidget>): WorkspaceConfig {
  return mapSections(config, (s) => ({ ...s, widgets: s.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
}

export function removeWidget(config: WorkspaceConfig, id: string): WorkspaceConfig {
  return mapSections(config, (s) => ({ ...s, widgets: s.widgets.filter((w) => w.id !== id) }));
}

export function duplicateWidget(config: WorkspaceConfig, id: string): { config: WorkspaceConfig; id: string } | null {
  const at = locate(config, id);
  if (!at) return null;
  const original = config.sections[at.section].widgets[at.index];
  if (SINGLE_WIDGETS.includes(original.type)) return null;
  const copy: WorkspaceWidget = JSON.parse(JSON.stringify(original));
  copy.id = newId(original.type);
  if (copy.config.items) copy.config.items = copy.config.items.map((i) => ({ ...i, id: newId('item') }));
  return {
    config: mapSections(config, (s) => (s.id !== config.sections[at.section].id ? s : { ...s, widgets: [...s.widgets.slice(0, at.index + 1), copy, ...s.widgets.slice(at.index + 1)] })),
    id: copy.id,
  };
}

/** Move a widget to a section and position (index counted after it is taken out). */
export function moveWidget(config: WorkspaceConfig, id: string, toSectionId: string, toIndex: number): WorkspaceConfig {
  const at = locate(config, id);
  if (!at || !config.sections.some((s) => s.id === toSectionId)) return config;
  const w = config.sections[at.section].widgets[at.index];
  const without = removeWidget(config, id);
  return mapSections(without, (s) => {
    if (s.id !== toSectionId) return s;
    const widgets = [...s.widgets];
    widgets.splice(Math.max(0, Math.min(toIndex, widgets.length)), 0, w);
    return { ...s, widgets };
  });
}

/** One step earlier/later in reading order, crossing into the next section at the ends. */
export function nudgeWidget(config: WorkspaceConfig, id: string, by: -1 | 1): WorkspaceConfig {
  const at = locate(config, id);
  if (!at) return config;
  const sec = config.sections[at.section];
  const next = at.index + by;
  if (next >= 0 && next < sec.widgets.length) return moveWidget(config, id, sec.id, next);
  const other = config.sections[at.section + by];
  if (!other) return config;
  return moveWidget(config, id, other.id, by < 0 ? other.widgets.length : 0);
}

export function addSection(config: WorkspaceConfig, title = ''): WorkspaceConfig {
  return { ...config, sections: [...config.sections, { id: newId('section'), ...(title ? { title } : {}), widgets: [] }] };
}

export function updateSection(config: WorkspaceConfig, id: string, patch: Partial<WorkspaceSection>): WorkspaceConfig {
  return mapSections(config, (s) => (s.id === id ? { ...s, ...patch } : s));
}

export function moveSection(config: WorkspaceConfig, id: string, by: -1 | 1): WorkspaceConfig {
  const i = config.sections.findIndex((s) => s.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= config.sections.length) return config;
  const sections = [...config.sections];
  [sections[i], sections[j]] = [sections[j], sections[i]];
  return { ...config, sections };
}

/** Removing a section keeps its cards: they move to the section above (or below). */
export function removeSection(config: WorkspaceConfig, id: string): WorkspaceConfig {
  const i = config.sections.findIndex((s) => s.id === id);
  if (i < 0 || config.sections.length < 2) return config;
  const gone = config.sections[i];
  const into = i > 0 ? i - 1 : 1;
  const sections = config.sections.map((s, k) => (k === into ? { ...s, widgets: into < i ? [...s.widgets, ...gone.widgets] : [...gone.widgets, ...s.widgets] } : s));
  sections.splice(i, 1);
  return { ...config, sections };
}

export function widgetCount(config: WorkspaceConfig): number {
  return config.sections.reduce((n, s) => n + s.widgets.length, 0);
}
