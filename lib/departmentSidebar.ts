/** Department Overview sidebar — widget names and starter layouts (Dec 10 2026). Rules: api/_utils/departments/sidebar.ts */
import {
  REPEATABLE_WIDGETS,
  SIDEBAR_WIDGET_TYPES,
  type SidebarVisibility,
  type SidebarWidget,
  type SidebarWidgetType,
} from '../api/_utils/departments/sidebar';

export { REPEATABLE_WIDGETS, SIDEBAR_WIDGET_TYPES, SIDEBAR_LIMITS, canSeeWidget } from '../api/_utils/departments/sidebar';
export type { SidebarVisibility, SidebarWidget, SidebarWidgetType };

export const WIDGET_INFO: Record<SidebarWidgetType, { name: string; blurb: string }> = {
  coming_up: { name: 'Coming up', blurb: 'Next approved activity and the latest announcement' },
  team_rota: { name: 'On duty', blurb: 'Next shifts from the Schedule tab and who is serving' },
  at_a_glance: { name: 'At a glance', blurb: 'People, leaders, attendance and upcoming activities' },
  core_values: { name: 'Core values', blurb: 'The department’s values as chips' },
  leadership: { name: 'Leadership', blurb: 'Head, assistants, secretary and treasurer' },
  scripture: { name: 'Scripture focus', blurb: 'A theme verse for the department' },
  quick_links: { name: 'Quick links', blurb: 'Forms, folders, Ka Link rooms and other links' },
  note: { name: 'Note', blurb: 'A short message or reminder you write' },
};

export const VISIBILITY_LABELS: Record<SidebarVisibility, string> = {
  everyone: 'Everyone',
  members: 'Department members',
  leaders: 'Leaders only',
};

export function widgetTitle(w: SidebarWidget): string {
  return w.title?.trim() || WIDGET_INFO[w.type].name;
}

export function newWidgetId(type: SidebarWidgetType): string {
  return `${type.replace(/_/g, '-')}-${Math.random().toString(36).slice(2, 8)}`;
}

function w(type: SidebarWidgetType, extra: Partial<SidebarWidget> = {}): SidebarWidget {
  return { id: type.replace(/_/g, '-'), type, visibility: 'everyone', ...extra };
}

export type SidebarTemplate = { key: string; name: string; match: RegExp | null; build: () => SidebarWidget[] };

// Verses are from the King James Version (public domain); departments can change them.
export const SIDEBAR_TEMPLATES: SidebarTemplate[] = [
  {
    key: 'prayer', name: 'Prayer ministry', match: /interce|prayer|watch/i,
    build: () => [
      w('team_rota', { title: 'On watch' }), w('coming_up'),
      w('scripture', { text: 'And I sought for a man among them, that should make up the hedge, and stand in the gap before me for the land.', reference: 'Ezekiel 22:30 (KJV)' }),
      w('core_values'), w('leadership'),
    ],
  },
  {
    key: 'worship', name: 'Music & worship', match: /worship|music|choir|praise|media|sound|tech/i,
    build: () => [
      w('coming_up'), w('team_rota', { title: 'Serving this week' }),
      w('scripture', { text: 'Serve the LORD with gladness: come before his presence with singing.', reference: 'Psalm 100:2 (KJV)' }),
      w('quick_links', { title: 'Resources', visibility: 'members', links: [] }), w('core_values'), w('leadership'),
    ],
  },
  {
    key: 'children', name: 'Children & youth', match: /child|kid|youth|teen|sunday school|junior/i,
    build: () => [
      w('team_rota', { title: 'Volunteers on duty' }), w('coming_up'), w('at_a_glance', { visibility: 'members' }),
      w('scripture', { text: 'Train up a child in the way he should go: and when he is old, he will not depart from it.', reference: 'Proverbs 22:6 (KJV)' }),
      w('core_values'), w('leadership'),
    ],
  },
  {
    key: 'service', name: 'Ushers & hospitality', match: /usher|protocol|hospitality|welcome|security|transport|sanitation|catering/i,
    build: () => [w('team_rota'), w('coming_up'), w('at_a_glance', { visibility: 'members' }), w('core_values'), w('leadership')],
  },
  {
    key: 'standard', name: 'Standard', match: null,
    build: () => [w('coming_up'), w('team_rota'), w('core_values'), w('leadership')],
  },
];

export function starterTemplate(departmentName: string): SidebarTemplate {
  return SIDEBAR_TEMPLATES.find((t) => t.match?.test(departmentName)) || SIDEBAR_TEMPLATES[SIDEBAR_TEMPLATES.length - 1];
}

/** What to show: the saved layout, or the starter for this department's name. */
export function effectiveSidebar(saved: SidebarWidget[] | null | undefined, departmentName: string): { widgets: SidebarWidget[]; isStarter: boolean } {
  if (saved) return { widgets: saved, isStarter: false };
  return { widgets: starterTemplate(departmentName).build(), isStarter: true };
}
