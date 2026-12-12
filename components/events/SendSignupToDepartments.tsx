/**
 * "Send sign-up to every department" (Dec 11 2026): from an event's sign-up list, post one
 * announcement with a Sign up button to every department at once (or to every department's
 * leaders). Church leadership and the Administration department; the server checks.
 */
import React, { useState } from 'react';
import { Building2, Loader2, Send, X } from 'lucide-react';
import { departmentsApi } from '../../lib/departments';
import { EVENT_BUTTON_LABELS } from '../common/AnnouncementLinks';

export const SEND_TO_ALL_DEPARTMENTS_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'PASTOR', 'APOSTLE', 'ADMIN_STAFF', 'SECRETARY', 'ASST_SECRETARY', 'FIRST_LADY']);

export default function SendSignupToDepartments({ eventId, eventName, eventDate, compact }: { eventId: string; eventName: string; eventDate?: string; /** Icon-only button (Event RSVPs card). */ compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [label, setLabel] = useState('Sign up');
  const [leadersOnly, setLeadersOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const start = () => {
    setTitle(`Sign up: ${eventName}`.slice(0, 120));
    setMessage(`Please sign up for ${eventName}${eventDate ? ` (${eventDate})` : ''}. Tap the button below — it takes a minute.`.slice(0, 2000));
    setLabel('Sign up');
    setLeadersOnly(false);
    setError('');
    setDone('');
    setOpen(true);
  };

  const send = async () => {
    if (title.trim().length < 2) return setError('Give the announcement a title.');
    if (!window.confirm(leadersOnly ? 'Send this to the leaders of every department?' : 'Send this to every department? Every member’s bell will ring.')) return;
    setBusy(true);
    setError('');
    try {
      const out = (await departmentsApi.post({
        action: 'announce_all_departments',
        title,
        body: message,
        rsvpEventId: eventId,
        linkLabel: label,
        audience: leadersOnly ? 'all_leaders' : 'all_departments',
      })) as { departments?: number; people?: number };
      setDone(`Sent to ${out.departments ?? 'every'} departments${typeof out.people === 'number' ? ` · ${out.people} people notified` : ''}.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const input = 'mt-1 block min-h-[46px] w-full rounded-xl border border-gray-200 bg-white px-3 text-base';
  return (
    <>
      {compact ? (
        <button type="button" onClick={start} title="Send to every department" aria-label="Send sign-up to every department" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-black/[0.1] bg-white text-[#1d372c] hover:bg-[#1d372c]/5">
          <Building2 size={18} />
        </button>
      ) : (
        <button type="button" onClick={start} className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#1d372c]/20 bg-white px-4 text-sm font-semibold text-[#1d372c] hover:bg-[#1d372c]/5">
          <Building2 size={16} /> Send to every department
        </button>
      )}
      {open && (
        <div className="fixed inset-0 z-[500] flex items-end justify-center bg-black/40 lg:items-center" onClick={() => !busy && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Send sign-up to every department" className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 lg:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-gray-400">Every department</p>
                <h2 className="text-lg font-black text-[#0d1a14]">Send this sign-up</h2>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-500"><X size={20} /></button>
            </div>
            {done ? (
              <div className="mt-4 space-y-4">
                <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{done}</p>
                <p className="text-sm text-gray-600">It’s in each department’s Announcements with a “{label}” button that opens this sign-up page.</p>
                <button type="button" onClick={() => setOpen(false)} className="min-h-[46px] w-full rounded-2xl bg-[#1d372c] font-bold text-white">Done</button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <label className="block text-sm font-bold">Title
                  <input className={input} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="block text-sm font-bold">Message
                  <textarea className={`${input} min-h-[110px] py-2`} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
                </label>
                <div>
                  <p className="text-sm font-bold">Button says</p>
                  <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Button words">
                    {['Sign up', ...EVENT_BUTTON_LABELS.filter((l) => l !== 'Sign up')].map((l) => (
                      <button key={l} type="button" role="radio" aria-checked={label === l} onClick={() => setLabel(l)}
                        className={`min-h-[38px] rounded-full border px-3 text-sm font-bold ${label === l ? 'border-[#1d372c] bg-[#1d372c] text-white' : 'border-gray-200 text-gray-700'}`}>{l}</button>
                    ))}
                  </div>
                </div>
                <fieldset>
                  <legend className="text-sm font-bold">Who gets it</legend>
                  <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup">
                    {[[false, 'Every member', 'All departments'], [true, 'Leaders only', 'Heads, assistants, secretaries, treasurers']].map(([v, t, d]) => (
                      <button key={String(v)} type="button" role="radio" aria-checked={leadersOnly === v} onClick={() => setLeadersOnly(v as boolean)}
                        className={`min-h-[56px] rounded-2xl border-2 p-2 text-left ${leadersOnly === v ? 'border-[#1d372c] bg-white' : 'border-gray-100 bg-gray-50'}`}>
                        <span className="block text-sm font-black">{t as string}</span>
                        <span className="block text-xs text-gray-500">{d as string}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
                <button type="button" disabled={busy} onClick={() => void send()} className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1d372c] font-bold text-white disabled:opacity-50">
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send to every department
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
