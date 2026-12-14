import React, { useRef, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { signedInAppUrl } from '../../lib/awcOne';
import { startedCallPath, URGENT_ANNOUNCEMENT_LINK } from '../../lib/priorityAlerts';
import { authedFetch } from '../../lib/authedFetch';
import { useVaultPoll } from '../../lib/useVaultPoll';

const inbox = '/api/vault?resource=notifications';

export function PriorityAlert() {
  const [alert, setAlert] = useState<{ id: string; type: string; link: string; title: string; body: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [openingCall, setOpeningCall] = useState(false);
  const acknowledged = useRef<string | null>(null);
  const refresh = useVaultPoll(async () => {
    const res = await authedFetch(`${inbox}&priority_unread=1`);
    if (!res.ok) return;
    const { notification } = await res.json();
    setAlert(notification && notification.id !== acknowledged.current ? notification : null);
  }, { intervalMs: 30_000 });

  if (!alert) return null;

  const call = alert.type === 'community_huddle_started' ? startedCallPath(alert.link) : null;
  const destination = alert.type === 'announcement' && alert.link === URGENT_ANNOUNCEMENT_LINK
    ? URGENT_ANNOUNCEMENT_LINK
    : alert.type === 'assignment' && alert.link === '/admit-members' ? '/admit-members' : null;
  const openCall = async () => {
    if (!call || openingCall) return;
    setOpeningCall(true);
    try {
      window.location.assign(await signedInAppUrl('chat', true, call));
    } finally {
      setOpeningCall(false);
    }
  };

  const dismiss = async () => {
    setBusy(true);
    setError(false);
    try {
      const res = await authedFetch(inbox, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: alert.id, dismiss_duplicates: true }),
      });
      if (!res.ok) throw new Error('Dismissal failed');
      acknowledged.current = alert.id;
      setAlert((current) => current?.id === alert.id ? null : current);
      refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Priority alert" className="relative mx-4 my-3 shrink-0 rounded-2xl border border-amber-500 bg-amber-50 p-4 pr-14 text-amber-950 sm:mx-8">
      <div className="flex flex-wrap items-center gap-3">
        <BellRing size={22} aria-hidden />
        <div className="min-w-0 flex-1" role="status">
          <h2 className="font-extrabold">{alert.type === 'announcement' ? 'Urgent: ' : ''}{alert.title}</h2>
          {alert.body && <p className="mt-1 text-sm">{alert.body}</p>}
        </div>
        {destination && <Link className="inline-flex min-h-[44px] items-center rounded-lg bg-[#163d2c] px-4 text-sm font-bold text-white" to={destination}>{destination === '/admit-members' ? 'Review applicant' : 'Open announcements'}</Link>}
        {call && <button type="button" disabled={openingCall} onClick={() => void openCall()}
          className="min-h-[44px] rounded-lg bg-[#163d2c] px-4 text-sm font-bold text-white disabled:opacity-60">
          {openingCall ? 'Opening…' : 'Open Ka Link'}
        </button>}
      </div>
      <button type="button" disabled={busy} onClick={() => void dismiss()}
        aria-label={busy ? 'Dismissing alert' : 'Dismiss alert'} title="Dismiss alert"
        className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-lg text-amber-950 hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-800 disabled:opacity-60">
        <X size={22} aria-hidden />
      </button>
      {error && <p role="alert" className="mt-2 text-sm">Couldn’t dismiss this alert. Try again.</p>}
    </section>
  );
}
