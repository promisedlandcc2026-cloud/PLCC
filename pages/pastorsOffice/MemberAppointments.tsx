import React, { useEffect, useState } from 'react';
import { officeZone, ugandaInstant } from './ugandaTime';

type MemberRequest = {
  id: string;
  category: string;
  status: string;
  version: number;
  preferred_start: string;
  pastoral_appointments: {starts_at:string} | {starts_at:string}[] | null;
};
type OfficeApi = (resource: string, body?: object) => Promise<any>;
const resource = 'pastors-office-requests';
const field = 'block w-full rounded-lg border bg-white p-2 text-[#102d50]';

export default function MemberAppointments({ api }: { api: OfficeApi }) {
  const [offices, setOffices] = useState<{id: string; pastorName: string}[]>([]);
  const [requests, setRequests] = useState<MemberRequest[]>([]);
  const [preferences, setPreferences] = useState<{reminders_enabled: boolean; reminder_hours: number}>();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const refresh = async () => setRequests((await api(resource)).requests);
  useEffect(() => {
    void Promise.all([api(resource + '&scope=available'), api(resource)])
      .then(([directory, mine]) => {
        setOffices(directory.offices);
        setRequests(mine.requests);
        setReady(true);
      }).catch(err => setError(err.message));
    void api(resource + '&scope=preferences')
      .then(pref => setPreferences(pref.preferences))
      .catch(err => setError(err.message));
  }, [api]);

  async function save(body: object, success: string, form?: HTMLFormElement) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api(resource, body);
      setNotice(success);
      form?.reset();
      await refresh();
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const preferredStart = ugandaInstant(String(values.get('preferredStart')));
    if (!preferredStart || Date.parse(preferredStart) <= Date.now()) {
      setError('Choose a future time in Uganda.');
      return;
    }
    void save({
      action: 'submit', officeId: values.get('officeId'), category: values.get('category'),
      preferredStart, timeZone: officeZone, contactPreference: values.get('contactPreference'),
      message: values.get('message'),
    }, 'Request sent. Check My requests for updates.', form);
  }

  return <section className="mt-4 rounded-xl border bg-white p-5" id="appointment-requests">
    <h2 className="font-serif text-2xl font-bold">Appointment requests</h2>
    <p className="mt-1 text-sm">Choose an office and a preferred time in Uganda (Africa/Kampala). The office will confirm the appointment after review.</p>
    {error && <p role="alert" className="mt-3 text-red-800">{error}</p>}
    {notice && <p role="status" className="mt-3 text-green-800">{notice}</p>}
    {!ready && !error && <p role="status">Loading appointment requests…</p>}
    {ready && (offices.length ? <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
      <label>Office<select name="officeId" className={field}>{offices.map(office => <option key={office.id} value={office.id}>{office.pastorName}</option>)}</select></label>
      <label>Request type<select name="category" className={field}><option value="appointment">Appointment</option><option value="counseling">Counseling</option><option value="baptism">Baptism</option></select></label>
      <label>Preferred time<input type="datetime-local" name="preferredStart" required className={field}/></label>
      <label>Contact preference<select name="contactPreference" className={field}><option value="app">Canaan notifications</option><option value="phone">Profile phone</option><option value="email">Profile email</option></select></label>
      <label className="sm:col-span-2">Short note for the pastor (optional)<textarea name="message" maxLength={500} className={field}/></label>
      <button disabled={busy} className="min-h-11 rounded-lg bg-[#102d50] px-4 text-white disabled:opacity-50">Send appointment request</button>
    </form> : <p className="mt-3">There are no offices accepting requests yet.</p>)}
    {ready && <div className="mt-5 border-t pt-4"><h3 className="font-bold">My requests</h3>
      {requests.length === 0 && <p className="text-sm">No requests yet.</p>}
      <ul className="divide-y">{requests.map(request => {
        const appointment = Array.isArray(request.pastoral_appointments) ? request.pastoral_appointments[0] : request.pastoral_appointments;
        const time = appointment?.starts_at || request.preferred_start;
        return <li key={request.id} className="py-3">
          <p className="font-semibold capitalize">{request.category} · {request.status.replaceAll('_', ' ')}</p>
          <p className="text-sm">{appointment ? 'Appointment' : 'Preferred'} · {new Date(time).toLocaleString(undefined, {timeZone: officeZone})}</p>
          {['requested','proposed','awaiting_approval','confirmed','reschedule_requested'].includes(request.status) &&
            <button disabled={busy} className="mt-2 min-h-11 rounded-lg border px-3" onClick={() => {
              if (window.confirm('Cancel this request?')) void save({ action:'cancel', requestId:request.id, version:request.version }, 'Request cancelled.');
            }}>Cancel request</button>}
          {request.status === 'confirmed' && <button disabled={busy} className="ml-2 min-h-11 rounded-lg border px-3" onClick={() =>
            void save({action:'request_reschedule', requestId:request.id, version:request.version}, 'Rescheduling requested.')
          }>Request a new time</button>}
        </li>;
      })}</ul>
    </div>}
    {preferences && <form className="mt-4 flex flex-wrap items-end gap-3 border-t pt-4" onSubmit={event => {
      event.preventDefault();
      void save({action:'set_preferences', remindersEnabled:preferences.reminders_enabled, reminderHours:preferences.reminder_hours}, 'Reminder preferences saved.');
    }}>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={preferences.reminders_enabled} onChange={event => setPreferences({...preferences, reminders_enabled:event.target.checked})}/> Appointment reminders</label>
      <label>Hours before<input type="number" min={1} max={168} required value={preferences.reminder_hours || ''} className={field} onChange={event => setPreferences({...preferences, reminder_hours:Number(event.target.value)})}/></label>
      <button disabled={busy} className="min-h-11 rounded-lg border px-4">Save reminders</button>
    </form>}
  </section>;
}
