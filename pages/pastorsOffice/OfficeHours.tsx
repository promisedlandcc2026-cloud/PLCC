import React, { useEffect, useState } from 'react';

type Hours = { day: number; start: string; end: string };
type Schedule = { hours: Hours[]; cutoff: string | null };
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const resource = 'pastors-office-requests';

export default function OfficeHours({ officeId, canEdit, api }: {
  officeId: string;
  canEdit: boolean;
  api: (resource: string, body?: object) => Promise<any>;
}) {
  const [schedule, setSchedule] = useState<Schedule>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void api(`${resource}&scope=schedule&officeId=${encodeURIComponent(officeId)}`)
      .then(data => { if (active) setSchedule(data.schedule); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [api, officeId]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!schedule) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(resource, { action:'set_schedule', officeId, ...schedule });
      setNotice('Working hours saved.');
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <section className="mt-4 rounded-xl border bg-white p-5">
    <h2 className="font-serif text-xl font-bold">Working hours and appointment cutoff</h2>
    <p className="mt-1 text-sm">Choose the days that accept appointments. With no days selected, any day can be requested. The optional cutoff is the latest an appointment may end in Uganda time.</p>
    {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
    {notice && <p role="status" className="mt-2 text-green-800">{notice}</p>}
    {!schedule && !error && <p role="status" className="mt-2">Loading working hours…</p>}
    {schedule && <form className="mt-3" onSubmit={save}>
      <fieldset disabled={!canEdit || busy} className="space-y-2">
        <legend className="sr-only">Weekly working hours</legend>
        {days.map((day, index) => {
          const hours = schedule.hours.find(item => item.day === index);
          function change(next?: Hours) {
            setSchedule(current => current && ({...current, hours:[
              ...current.hours.filter(item => item.day !== index), ...(next ? [next] : []),
            ]}));
          }
          return <div key={day} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2">
            <label className="flex min-h-11 w-28 items-center gap-2"><input type="checkbox" checked={Boolean(hours)}
              onChange={event => change(event.target.checked ? { day:index, start:'09:00', end:'17:00' } : undefined)}/>{day}</label>
            {hours && <>
              <label className="text-sm">From<input aria-label={`${day} opening time`} className="ml-1 rounded border bg-white p-2" type="time" required value={hours.start} onChange={event => change({...hours, start:event.target.value})}/></label>
              <label className="text-sm">To<input aria-label={`${day} closing time`} className="ml-1 rounded border bg-white p-2" type="time" required value={hours.end} onChange={event => change({...hours, end:event.target.value})}/></label>
            </>}
          </div>;
        })}
        <label className="block text-sm">Daily cutoff (optional)<input className="ml-2 rounded border bg-white p-2" type="time" value={schedule.cutoff || ''} onChange={event => setSchedule({...schedule, cutoff:event.target.value || null})}/></label>
        {canEdit && <button className="min-h-11 rounded-lg bg-[#102d50] px-4 text-white">Save working hours</button>}
      </fieldset>
    </form>}
  </section>;
}
