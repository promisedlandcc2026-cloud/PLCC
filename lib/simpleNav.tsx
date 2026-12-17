import {
  Building2,
  LayoutDashboard,
  User,
  Users,
  Home,
  Calendar,
  Baby,
  Image,
  Shield,
  Landmark,
  Heart,
  HeartHandshake,
  Megaphone,
  ClipboardList,
  MessageSquare,
  Users2,
  Settings,
  ListChecks,
  ScanLine,
  ClipboardCheck,
  BookOpen,
  FileEdit,
  BarChart3,
  Clapperboard,
  Coins,
  HandCoins, HandHeart, Archive, Bell, Radio, Music, ShieldBan, KeyRound, LayoutGrid, UserCog, Puzzle } from 'lucide-react';
import { NavItem, Section } from '../types';
import {
  DEFAULT_FELLOWSHIP_EVENT_ID,
} from '../api/_utils/fellowshipEventConfig';
import { firstfruitsUrl } from '../api/_utils/plccOrigins';

/** Firstfruits — the church's online giving site. Gifts made there are recorded in the DCB. */
export const TITHE_URL = firstfruitsUrl();

export type SimpleNavLink = NavItem & {
  section?: Section;
  children?: SimpleNavLink[];
};

export type SimpleNavGroup = {
  id: string;
  label: string;
  /** When true, group starts collapsed unless the current route is inside it. */
  collapsible?: boolean;
  items: SimpleNavLink[];
};

/** Everyday menu — grouped for a cleaner left panel. */
export const SIMPLE_NAV_GROUPS: SimpleNavGroup[] = [
  {
    id: 'main',
    label: 'Main',
    items: [
      { label: 'Home', path: '/dashboard', icon: <LayoutDashboard size={18} />, section: Section.Dashboard },
      { label: 'Members', path: '/members', icon: <Users size={18} />, section: Section.People },
      // Core departments (Nov 25 2026): every member sees their departments; access is checked per department on the server.
      { label: 'Departments', path: '/departments', icon: <Building2 size={18} />, section: Section.Community },
      { label: 'My Family', path: '/family', icon: <Heart size={18} />, section: Section.People },
      { label: 'My Profile', path: '/church-profile', icon: <User size={18} />, section: Section.People },
      { label: 'Households', path: '/households', icon: <Home size={18} />, section: Section.People },
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    items: [
      {
        label: 'Sessions',
        path: '/attendance/sessions',
        icon: <ClipboardList size={18} />,
        section: Section.Attendance,
      },
      {
        label: 'Attendance dashboard',
        path: '/attendance/dashboard',
        icon: <BarChart3 size={18} />,
        section: Section.Attendance,
      },
      {
        label: 'Prayer attendance',
        path: '/attendance/prayer',
        icon: <BarChart3 size={18} />,
        section: Section.Attendance,
      },
      {
        label: "Today's check-ins",
        path: '/events/who-checked-in',
        icon: <ListChecks size={18} />,
        section: Section.Attendance,
      },
    ],
  },
  {
    id: 'events',
    label: 'Events & check-in',
    collapsible: true,
    items: [
      { label: 'Overview', path: '/events/overview', icon: <Calendar size={18} />, section: Section.Events },
      { label: 'Serve opportunities', path: '/events/serve', icon: <HeartHandshake size={18} />, section: Section.Events },
      {
        // One entry for every event with an RSVP on; pick the event on the page.
        label: 'Event RSVPs',
        path: '/events/cookout-rsvps',
        icon: <ClipboardCheck size={18} />,
        section: Section.Events,
      },
      {
        label: 'RSVP Archive',
        path: '/events/rsvp-archive',
        icon: <Archive size={18} />,
        section: Section.Events,
      },
      {
        label: 'Start check-in',
        path: '/events/check-someone-in',
        icon: <ScanLine size={18} />,
        section: Section.Events,
      },
      {
        label: 'Kids Kiosk',
        path: '/events/kids-kiosk',
        icon: <Baby size={18} />,
        section: Section.Events,
      },
      {
        label: 'Kids Plans',
        path: '/events/kids-plans',
        icon: <Image size={18} />,
        section: Section.Events,
      },
      {
        label: 'Kids Bucks',
        path: '/events/kids-bucks',
        icon: <Coins size={18} />,
        section: Section.Events,
      },
      {
        label: 'Flyer share',
        path: '/events/flyer-share',
        icon: <Megaphone size={18} />,
        section: Section.Events,
      },
      // Moved here from the account menu ("System Alerts")
      { label: 'Event alerts', path: '/events/alerts', icon: <Bell size={18} />, section: Section.Events },
    ],
  },
  {
    id: 'giving',
    label: 'Giving',
    items: [
      { label: 'Give', path: '/giving', icon: <HandCoins size={18} />, section: Section.Giving },
      { label: 'Fundraisers', path: '/fundraisers', icon: <Coins size={18} />, section: Section.Giving },
      {
        label: 'Finance',
        path: '/finance/ledger',
        icon: <Landmark size={18} />,
        section: Section.Finance,
      },
    ],
  },
  {
    // Was "Connect" (Tribes' old name). Everyday church life for everyone.
    id: 'church-life',
    label: 'Church life',
    items: [
      { label: 'Community', path: '/community/feed', icon: <Users2 size={18} />, section: Section.Community },
      { label: 'Prayer', path: '/community/prayer-wall', icon: <Heart size={18} />, section: Section.Community },
      { label: 'Prayer Watch', path: '/community/prayer-watch', icon: <HandHeart size={18} />, section: Section.Community },
      { label: 'Daily Devotional', path: '/community/daily-devotional', icon: <BookOpen size={18} />, section: Section.Community },
      { label: 'Games', path: '/community/games', icon: <Puzzle size={18} />, section: Section.Community },
      { label: 'Sermon Notes', path: '/community/sermon-notes', icon: <BookOpen size={18} />, section: Section.Community },
      { label: 'Sermon Manager', path: '/community/sermons', icon: <FileEdit size={18} />, section: Section.Community },
      { label: 'Announcements', path: '/communication/announcements', icon: <Megaphone size={18} />, section: Section.Communication },
      { label: 'Pop-up announcements', path: '/communication/pop-ups', icon: <Megaphone size={18} />, section: Section.Communication },
      { label: 'How To Videos', path: '/help/how-to-videos', icon: <Clapperboard size={18} />, section: Section.Community },
      // Chat lives in Ka Link now; this opens it signed in.
      { label: 'Ka Link (chat & calls)', path: '/community/chat', icon: <MessageSquare size={18} />, section: Section.Community },
    ],
  },
  {
    // Ka Link leaders' tools — Pastor / Admin / Super Admin.
    id: 'ka-link',
    label: 'Ka Link tools',
    collapsible: true,
    items: [
      { label: 'Ka Link Team', path: '/admin/ka-link-team', icon: <Radio size={18} />, section: Section.More },
      { label: 'Ka Link Music', path: '/admin/ka-link-music', icon: <Music size={18} />, section: Section.More },
      { label: 'Blocked Members', path: '/admin/blocked-members', icon: <ShieldBan size={18} />, section: Section.More },
      { label: 'Sign-in Problems', path: '/admin/sign-in-problems', icon: <KeyRound size={18} />, section: Section.More },
    ],
  },
  {
    // Records, rules and reports in one place (each only shows for the roles allowed to open it).
    // Organization, Security log and Audit log are tabs in Settings.
    id: 'admin',
    label: 'Admin',
    collapsible: true,
    items: [
      { label: 'Minutes', path: '/communication/minutes', icon: <ClipboardList size={18} />, section: Section.Communication },
      { label: 'Policies', path: '/admin/policies', icon: <BookOpen size={18} />, section: Section.More },
      { label: 'Consent', path: '/admin/consent-management', icon: <Shield size={18} />, section: Section.Events },
      { label: 'Staff & Roles', path: '/admin/users', icon: <UserCog size={18} />, section: Section.More },
      { label: 'Reports & Insights', path: '/reports', icon: <BarChart3 size={18} />, section: Section.More },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    items: [
      { label: 'Settings', path: '/settings', icon: <Settings size={18} />, section: Section.More },
      // Phones: the top-bar Apps button is hidden on narrow screens, so the switcher is here too.
      { label: 'Other PLCC apps', path: '/launcher', icon: <LayoutGrid size={18} />, section: Section.Dashboard },
    ],
  },
];

/** Flat list kept for any callers that still expect a single array. */
export const SIMPLE_NAV: SimpleNavLink[] = SIMPLE_NAV_GROUPS.flatMap((g) =>
  g.items.flatMap((item) => (item.children?.length ? [item, ...item.children] : [item]))
);

/** Staff path for a fellowship RSVP event (Cookout uses default query-less URL). */
/** Staff RSVP list for one event. Always names the event (no id = next upcoming event). */
export function fellowshipRsvpStaffPath(eventId: string): string {
  return `/events/cookout-rsvps?eventId=${encodeURIComponent(eventId || DEFAULT_FELLOWSHIP_EVENT_ID)}`;
}
