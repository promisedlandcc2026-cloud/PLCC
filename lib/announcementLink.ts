/**
 * Announcement buttons (Dec 11 2026): an announcement can carry one button — "RSVP now" for an
 * event's sign-up page, or any link with its own label. Shared by the API and the pages.
 * Links are stored as full addresses so the button works in Canaan, Tribes and anywhere else.
 */

export type AnnouncementLink = { url: string; label: string };

export const DEFAULT_LINK_LABEL = 'Open link';
export const RSVP_LINK_LABEL = 'RSVP now';

/** Turn what a leader typed into a safe link, or explain what's wrong. Empty → no button. */
export function cleanAnnouncementLink(
  rawUrl: unknown,
  rawLabel: unknown,
  opts: { canaanOrigin?: string } = {},
): { ok: true; value: AnnouncementLink | null } | { ok: false; error: string } {
  let url = String(rawUrl ?? '').trim();
  const label = String(rawLabel ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!url) return { ok: true, value: null };
  if (url.length > 500) return { ok: false, error: 'That link is too long.' };
  // In-app Canaan paths ("#/events/…/rsvp" or "/#/…") become full addresses.
  if (/^\/?#\//.test(url)) url = `${(opts.canaanOrigin || '').replace(/\/$/, '')}/${url.replace(/^\//, '')}`;
  // "www.example.com" or "plccone.org/…" without https://
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && /^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(url)) url = `https://${url}`;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: 'That doesn’t look like a link. Paste the full address, e.g. https://…' };
  }
  if (!['https:', 'http:', 'mailto:', 'tel:'].includes(parsed.protocol)) {
    return { ok: false, error: 'Links must start with https://, mailto: or tel:.' };
  }
  return { ok: true, value: { url: parsed.toString(), label: label || DEFAULT_LINK_LABEL } };
}

/** The sign-up page of an event with RSVP turned on. */
export function rsvpLinkFor(canaanOrigin: string, eventId: string): string {
  return `${canaanOrigin.replace(/\/$/, '')}/#/events/${encodeURIComponent(eventId)}/rsvp`;
}

/** Split text into plain parts and web addresses, so pages can make the addresses tappable. */
export function splitLinks(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  const re = /\b((?:https?:\/\/|www\.)[^\s<>()]+[^\s<>().,!?;:'"])/gi;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i) });
    const raw = m[1];
    out.push({ text: raw, href: raw.toLowerCase().startsWith('www.') ? `https://${raw}` : raw });
    last = i + raw.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
