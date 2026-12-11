/**
 * Announcement buttons and tappable links (Dec 11 2026). Same-app links open in place;
 * anything else opens in a new tab.
 */
import React from 'react';
import { ExternalLink } from 'lucide-react';
import { splitLinks } from '../../lib/announcementLink';

function isSameApp(href: string): boolean {
  try {
    return new URL(href, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

/** Text with web addresses made tappable (keeps line breaks when the parent uses whitespace-pre-line). */
export function LinkifiedText({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, i) =>
        part.href ? (
          <a key={i} href={part.href} target={isSameApp(part.href) ? undefined : '_blank'} rel="noreferrer" className="font-semibold text-[#0f3d2c] underline underline-offset-2 break-all" onClick={(e) => e.stopPropagation()}>
            {part.text}
          </a>
        ) : (
          <React.Fragment key={i}>{part.text}</React.Fragment>
        ),
      )}
    </>
  );
}

/** The announcement's button ("RSVP now", "Register", …). */
export function AnnouncementLinkButton({ url, label, color = '#0f3d2c' }: { url?: string | null; label?: string | null; color?: string }) {
  if (!url) return null;
  const same = isSameApp(url);
  return (
    <a
      href={url}
      target={same ? undefined : '_blank'}
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold text-white"
      style={{ background: color }}
    >
      {label || 'Open link'} {!same && <ExternalLink size={14} aria-hidden />}
    </a>
  );
}

export type ButtonChoice = { kind: 'none' | 'rsvp' | 'link'; rsvpEventId: string; linkUrl: string; linkLabel: string };
export const NO_BUTTON: ButtonChoice = { kind: 'none', rsvpEventId: '', linkUrl: '', linkLabel: '' };

/** Fields the API reads (rsvpEventId, or linkUrl + linkLabel). */
export function buttonFields(b: ButtonChoice): Record<string, string> {
  if (b.kind === 'rsvp' && b.rsvpEventId) return { rsvpEventId: b.rsvpEventId, linkLabel: b.linkLabel };
  if (b.kind === 'link' && b.linkUrl.trim()) return { linkUrl: b.linkUrl.trim(), linkLabel: b.linkLabel };
  return {};
}

/** "Add a button (optional)": RSVP for an event, or any link, with the words on the button. */
export function AnnouncementButtonPicker({
  value,
  onChange,
  rsvpEvents,
}: {
  value: ButtonChoice;
  onChange: (b: ButtonChoice) => void;
  rsvpEvents?: { id: string; name: string; date: string }[];
}) {
  const input = 'mt-1 block min-h-[44px] w-full rounded-xl border border-gray-200 bg-white px-3 text-base';
  const events = rsvpEvents || [];
  return (
    <fieldset className="mt-3 rounded-2xl border border-gray-100 bg-[#FBF7EE] p-3">
      <legend className="px-1 text-sm font-bold text-gray-600">Add a button <span className="font-normal text-gray-400">(optional)</span></legend>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1" role="radiogroup" aria-label="Button">
        {([['none', 'No button'], ['rsvp', 'RSVP'], ['link', 'Link']] as const).map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={value.kind === kind}
            onClick={() => onChange({ ...value, kind, linkLabel: kind === 'rsvp' && !value.linkLabel ? 'RSVP now' : value.linkLabel })}
            className={`min-h-[40px] rounded-lg text-sm font-bold ${value.kind === kind ? 'bg-[#0f3d2c] text-white' : 'text-gray-600'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {value.kind === 'rsvp' && (
        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_180px]">
          <label className="block text-xs font-bold text-gray-500">Event
            <select className={input} value={value.rsvpEventId} onChange={(e) => onChange({ ...value, rsvpEventId: e.target.value })}>
              <option value="">Choose an event…</option>
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name} · {ev.date}</option>)}
            </select>
            {!events.length && <span className="mt-1 block font-normal text-gray-400">No upcoming events have an RSVP page. Turn on “Create signup page” on an event first.</span>}
          </label>
          <label className="block text-xs font-bold text-gray-500">Button says
            <input className={input} maxLength={40} value={value.linkLabel} placeholder="RSVP now" onChange={(e) => onChange({ ...value, linkLabel: e.target.value })} />
          </label>
        </div>
      )}
      {value.kind === 'link' && (
        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_180px]">
          <label className="block text-xs font-bold text-gray-500">Link
            <input className={input} inputMode="url" value={value.linkUrl} placeholder="https://…" onChange={(e) => onChange({ ...value, linkUrl: e.target.value })} />
          </label>
          <label className="block text-xs font-bold text-gray-500">Button says
            <input className={input} maxLength={40} value={value.linkLabel} placeholder="Open link" onChange={(e) => onChange({ ...value, linkLabel: e.target.value })} />
          </label>
        </div>
      )}
      <p className="mt-2 text-xs text-gray-500">Web addresses typed in the message also become tappable links.</p>
    </fieldset>
  );
}
