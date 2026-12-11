import { cleanAnnouncementLink } from './announcementLink.js';
/**
 * Pop-up announcements (Dec 11 2026).
 *
 * Church leadership and department Heads publish an announcement that pops up when people open
 * PLCC ONE / Canaan, Ka Link, Tribes or the website. It can require an answer and can carry a
 * volunteer sign-up form. It switches itself on at starts_at and off at ends_at.
 * Shared by the API, the Canaan pages and the tests.
 */

export const POPUP_PLATFORMS = ['canaan', 'kalink', 'tribes', 'website'] as const;
export type PopupPlatform = (typeof POPUP_PLATFORMS)[number];
export const POPUP_PLATFORM_LABELS: Record<PopupPlatform, string> = {
  canaan: 'PLCC ONE / Canaan',
  kalink: 'Ka Link',
  tribes: 'Tribes',
  website: 'Website (www.plccone.org)',
};

/** Church time: Kampala, UTC+3 all year. */
export const CHURCH_UTC_OFFSET = '+03:00';

/** Languages members can read a pop-up in (same as the website). English is always written. */
export const POPUP_LANGS = ['en', 'lg', 'sw'] as const;
export type PopupLang = (typeof POPUP_LANGS)[number];
export const POPUP_LANG_LABELS: Record<PopupLang, string> = { en: 'English', lg: 'Luganda', sw: 'Kiswahili' };
export type PopupText = { title: string; body: string; signature: string };
export type PopupTranslations = Partial<Record<'lg' | 'sw', PopupText>>;

/** Keep only filled-in translations (a title and a message), trimmed to the same limits as English. */
export function cleanTranslations(raw: any): PopupTranslations {
  const out: PopupTranslations = {};
  for (const lang of ['lg', 'sw'] as const) {
    const t = raw?.[lang];
    const title = clip(t?.title, 120);
    const body = String(t?.body ?? '').replace(/\r\n/g, '\n').trim().slice(0, 4000);
    if (title.length >= 3 && body.length >= 10) out[lang] = { title, body, signature: clip(t?.signature, 120) };
  }
  return out;
}

export type PopupAudience = { kind: 'everyone' } | { kind: 'department'; departmentId: string };

export type PopupInput = {
  title: string;
  body: string;
  signature: string;
  audience: PopupAudience;
  platforms: PopupPlatform[];
  startsAt: string; // ISO
  endsAt: string; // ISO
  mustAnswer: boolean;
  volunteerForm: boolean;
  translations: PopupTranslations;
  /** Dec 11 2026: send people to this event's RSVP page instead of the pop-up's own form. */
  rsvpEventId: string | null;
  /** Words on the main button ("Sign up", "Register", …); '' = the usual wording. */
  buttonLabel: string;
  /** A link the main button opens instead (website, form, WhatsApp, …). */
  linkUrl: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clip = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** "2026-12-31" + "22:00" in church time → ISO instant. */
export function churchTimeToIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const ms = Date.parse(`${date}T${time}:00${CHURCH_UTC_OFFSET}`);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** ISO instant → { date, time } in church time, for the edit form. */
export function isoToChurchTime(iso: string): { date: string; time: string } {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return { date: '', time: '' };
  const local = new Date(ms + 3 * 3600_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

export function formatChurchTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Kampala', weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(ms));
}

export function popupLive(p: { starts_at: string; ends_at: string; ended_at?: string | null }, now: number = Date.now()): boolean {
  if (p.ended_at) return false;
  const start = Date.parse(p.starts_at);
  const end = Date.parse(p.ends_at);
  return Number.isFinite(start) && Number.isFinite(end) && start <= now && now < end;
}

/** Validate what a leader typed in Canaan. */
export function cleanPopupInput(body: any, now: number = Date.now()): { ok: true; value: PopupInput } | { ok: false; error: string } {
  const title = clip(body?.title, 120);
  const text = String(body?.body ?? '').replace(/\r\n/g, '\n').trim().slice(0, 4000);
  const signature = clip(body?.signature, 120);
  if (title.length < 3) return { ok: false, error: 'Give the announcement a title.' };
  if (text.length < 10) return { ok: false, error: 'Write the announcement message.' };
  const audience: PopupAudience = body?.audience?.kind === 'department'
    ? { kind: 'department', departmentId: String(body.audience.departmentId || '') }
    : { kind: 'everyone' };
  if (audience.kind === 'department' && !UUID.test(audience.departmentId)) return { ok: false, error: 'Choose the department this is for.' };
  const platforms = [...new Set((Array.isArray(body?.platforms) ? body.platforms : []).filter((p: string) => (POPUP_PLATFORMS as readonly string[]).includes(p)))] as PopupPlatform[];
  if (!platforms.length) return { ok: false, error: 'Choose at least one app to show it on.' };
  if (audience.kind === 'department' && platforms.includes('website')) {
    return { ok: false, error: 'A department announcement can’t go on the public website. Untick Website.' };
  }
  const startsAt = body?.startsAt && Number.isFinite(Date.parse(body.startsAt)) ? new Date(body.startsAt).toISOString() : new Date(now).toISOString();
  const endsAt = body?.endsAt && Number.isFinite(Date.parse(body.endsAt)) ? new Date(body.endsAt).toISOString() : '';
  if (!endsAt) return { ok: false, error: 'Choose when the announcement should stop showing.' };
  if (Date.parse(endsAt) <= Date.parse(startsAt)) return { ok: false, error: 'The end time must be after the start time.' };
  if (Date.parse(endsAt) <= now) return { ok: false, error: 'The end time has already passed.' };
  if (Date.parse(endsAt) - Date.parse(startsAt) > 120 * 86400_000) return { ok: false, error: 'An announcement can run for up to 120 days.' };
  const link = cleanAnnouncementLink(body?.linkUrl, '');
  if (!link.ok) return { ok: false, error: (link as { error: string }).error };
  const linkUrl = (link as { value: { url: string } | null }).value?.url || null;
  return {
    ok: true,
    value: {
      title, body: text, signature, audience, platforms, startsAt, endsAt,
      mustAnswer: body?.mustAnswer !== false, volunteerForm: body?.volunteerForm === true && !linkUrl,
      translations: cleanTranslations(body?.translations),
      // One action per pop-up: a link, an RSVP page, or the volunteer form.
      rsvpEventId: !linkUrl && UUID.test(String(body?.rsvpEventId || '')) ? String(body.rsvpEventId) : null,
      buttonLabel: clip(body?.buttonLabel, 40),
      linkUrl,
    },
  };
}

export type VolunteerForm = { name: string; phone: string; email: string; departments: string[]; availability: string; notes: string };

/** Validate a volunteer sign-up. */
export function cleanVolunteerForm(body: any): { ok: true; value: VolunteerForm } | { ok: false; error: string } {
  const name = clip(body?.name, 120);
  const phone = clip(body?.phone, 40);
  const email = clip(body?.email, 254).toLowerCase();
  const availability = clip(body?.availability, 300);
  const notes = String(body?.notes ?? '').trim().slice(0, 1000);
  const departments = [...new Set((Array.isArray(body?.departments) ? body.departments : []).map((d: unknown) => clip(d, 80)).filter(Boolean))].slice(0, 12) as string[];
  if (name.length < 2) return { ok: false, error: 'Please enter your full name.' };
  if ((phone.match(/\d/g) || []).length < 7) return { ok: false, error: 'Please enter a phone number we can reach you on.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'That email address doesn’t look right.' };
  if (!departments.length) return { ok: false, error: 'Choose at least one department you’d like to serve in.' };
  return { ok: true, value: { name, phone, email, departments, availability, notes } };
}

/** Who may publish to whom. */
export const CHURCH_WIDE_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'PASTOR', 'APOSTLE', 'ADMIN_STAFF', 'SECRETARY', 'ASST_SECRETARY', 'FIRST_LADY']);
export const DEPARTMENT_LEAD_ROLES = new Set(['HEAD', 'ASSISTANT_HEAD']);

export function canPublishTo(opts: {
  role: string | null | undefined;
  inAdministration: boolean;
  leadsDepartmentIds: string[];
  audience: PopupAudience;
}): boolean {
  const churchWide = CHURCH_WIDE_ROLES.has(String(opts.role || '').toUpperCase()) || opts.inAdministration;
  if (opts.audience.kind === 'everyone') return churchWide;
  return churchWide || opts.leadsDepartmentIds.includes(opts.audience.departmentId);
}

/** Should this viewer see this pop-up on this app right now? (answered ones are filtered separately) */
export function popupForViewer(
  p: { starts_at: string; ends_at: string; ended_at?: string | null; platforms: string[]; audience_department_id: string | null },
  viewer: { signedIn: boolean; departmentIds: string[]; platform: string },
  now: number = Date.now(),
): boolean {
  if (!popupLive(p, now)) return false;
  if (!(p.platforms || []).includes(viewer.platform)) return false;
  // Church-wide: everyone who opens the app, signed in or not (answers then stay on that device).
  if (!p.audience_department_id) return true;
  return viewer.signedIn && viewer.departmentIds.includes(p.audience_department_id);
}
