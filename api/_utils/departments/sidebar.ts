/**
 * Department Overview sidebar (Dec 10 2026). Pure, no I/O — shared by the server and the client.
 *
 * Each department arranges its own right-hand sidebar from a library of widgets. The layout is
 * stored as JSON in departments.sidebar (supabase/migrations/20261210120000_department_sidebar.sql).
 * null = not customised yet; the client then shows a starter layout picked from the department's name.
 */

export const SIDEBAR_WIDGET_TYPES = [
  'coming_up',
  'team_rota',
  'at_a_glance',
  'core_values',
  'leadership',
  'scripture',
  'quick_links',
  'note',
] as const;
export type SidebarWidgetType = (typeof SIDEBAR_WIDGET_TYPES)[number];

/** Widgets a sidebar can hold more than one of (each with its own content). */
export const REPEATABLE_WIDGETS: readonly SidebarWidgetType[] = ['scripture', 'quick_links', 'note'];

export const SIDEBAR_VISIBILITY = ['everyone', 'members', 'leaders'] as const;
export type SidebarVisibility = (typeof SIDEBAR_VISIBILITY)[number];

export type SidebarLink = { label: string; url: string };
export type SidebarWidget = {
  id: string;
  type: SidebarWidgetType;
  /** Custom heading; empty = the widget's usual name. */
  title?: string;
  visibility: SidebarVisibility;
  hidden?: boolean;
  /** scripture: the verse; note: the message. */
  text?: string;
  /** scripture: e.g. "Ezekiel 22:30 (KJV)". */
  reference?: string;
  links?: SidebarLink[];
};

export const SIDEBAR_LIMITS = { widgets: 20, title: 60, text: 1000, reference: 80, links: 8, label: 60, url: 500 } as const;

const ID = /^[a-z0-9_-]{1,40}$/i;
const URL_OK = /^https?:\/\/[^\s<>"']+$/i;

function str(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length > max ? null : t;
}

/**
 * Validate a sidebar sent by a client (strict: returns null if anything is wrong),
 * or tidy one read from the database (lenient: drops what it does not understand).
 */
export function cleanSidebar(input: unknown, strict = true): SidebarWidget[] | null {
  if (!Array.isArray(input)) return null;
  if (input.length > SIDEBAR_LIMITS.widgets) return strict ? null : cleanSidebar(input.slice(0, SIDEBAR_LIMITS.widgets), false);
  const out: SidebarWidget[] = [];
  const ids = new Set<string>();
  const singles = new Set<string>();
  for (const raw of input) {
    const w = raw as Record<string, unknown>;
    const fail = () => strict;
    if (!w || typeof w !== 'object') { if (fail()) return null; continue; }
    const type = w.type as SidebarWidgetType;
    if (!SIDEBAR_WIDGET_TYPES.includes(type)) { if (fail()) return null; continue; }
    if (!REPEATABLE_WIDGETS.includes(type)) {
      if (singles.has(type)) { if (fail()) return null; continue; }
      singles.add(type);
    }
    const id = typeof w.id === 'string' && ID.test(w.id) && !ids.has(w.id) ? w.id : null;
    if (!id) { if (fail()) return null; continue; }
    ids.add(id);
    const visibility = SIDEBAR_VISIBILITY.includes(w.visibility as SidebarVisibility) ? (w.visibility as SidebarVisibility) : null;
    if (!visibility && strict) return null;
    const title = str(w.title, SIDEBAR_LIMITS.title);
    const text = str(w.text, SIDEBAR_LIMITS.text);
    const reference = str(w.reference, SIDEBAR_LIMITS.reference);
    if ((title === null || text === null || reference === null) && strict) return null;
    const widget: SidebarWidget = { id, type, visibility: visibility || 'everyone' };
    if (title) widget.title = title;
    if (w.hidden === true) widget.hidden = true;
    if (type === 'scripture' || type === 'note') {
      if (text) widget.text = text;
      if (type === 'scripture' && reference) widget.reference = reference;
    }
    if (type === 'quick_links') {
      const links: SidebarLink[] = [];
      const list = Array.isArray(w.links) ? w.links : [];
      if (list.length > SIDEBAR_LIMITS.links && strict) return null;
      for (const l of list.slice(0, SIDEBAR_LIMITS.links)) {
        const label = str((l as any)?.label, SIDEBAR_LIMITS.label);
        const url = str((l as any)?.url, SIDEBAR_LIMITS.url);
        if (label === null || url === null || (url && !URL_OK.test(url))) { if (strict) return null; continue; }
        if (!label && !url) continue;
        if (!label || !url) { if (strict) return null; continue; }
        links.push({ label, url });
      }
      widget.links = links;
    }
    out.push(widget);
  }
  return out;
}

export type SidebarViewer = { canEdit: boolean; isMember: boolean; isLeader: boolean };

/** Can this person see this widget? Editors see everything so they can arrange it. */
export function canSeeWidget(w: Pick<SidebarWidget, 'visibility' | 'hidden'>, viewer: SidebarViewer): boolean {
  if (viewer.canEdit) return true;
  if (w.hidden) return false;
  if (w.visibility === 'leaders') return viewer.isLeader;
  if (w.visibility === 'members') return viewer.isMember || viewer.isLeader;
  return true;
}

/** The sidebar a viewer is sent: hidden and restricted widgets never leave the server for them. */
export function sidebarForViewer(widgets: SidebarWidget[] | null, viewer: SidebarViewer): SidebarWidget[] | null {
  if (!widgets) return null;
  return widgets.filter((w) => canSeeWidget(w, viewer));
}
