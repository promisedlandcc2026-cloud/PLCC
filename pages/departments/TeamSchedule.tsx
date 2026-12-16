/**
 * Departments → Schedule (Dec 2026): the team rota.
 *
 * Leaders add duty shifts (one-off or recurring), say how many people are needed and assign
 * people. Members see the whole rota, sign up for open places, confirm or say they can't
 * make it, and add shifts to their phone calendar. Times are Uganda time (EAT).
 * Assignments to pastor-approved activities (the older feature) still show below.
 */
import React, { useMemo, useState } from 'react';
import { CalendarPlus, Check, Clock, MapPin, Pencil, Plus, Repeat, Trash2, UserPlus, Users, X } from 'lucide-react';
import { fmtDay, fmtTime, kampalaParts, type DepartmentDetail, type TeamAssignment, type TeamShift } from '../../lib/departments';

const button = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-[#0f3d2c] hover:bg-gray-50 disabled:opacity-50';
const primary = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0f3d2c] px-4 py-2 text-sm font-bold text-white hover:bg-[#0b2e21] disabled:opacity-50';
const input = 'mt-1 block w-full rounded-xl border border-gray-200 bg-white p-2.5 text-[15px] outline-none focus:border-[#0f3d2c] focus:ring-2 focus:ring-[#0f3d2c]/15';
const SUGGESTED = ['Sunday 1st service', 'Sunday 2nd service', 'Midweek service', 'Morning Glory prayer', 'Lunch Hour prayer', 'Midnight Watch', 'Upper Room prayer', 'Rehearsal', 'Cleaning', 'Event setup'];
type View = 'upcoming' | 'mine' | 'open' | 'past';
type Save = (body: Record<string, unknown>, message?: string) => Promise<void>;

const kampalaDay = (iso: string) => kampalaParts(iso).date;
const isPast = (s: TeamShift) => Date.parse(s.startsAt) <= Date.now();
const filledCount = (s: TeamShift) => s.people.filter((p) => p.status !== 'DECLINED').length;

function icsFor(shift: TeamShift, department: string) {
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const end = shift.endsAt || new Date(Date.parse(shift.startsAt) + 3600_000).toISOString();
  const esc = (t: string) => t.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PLCC Canaan//Team schedule//EN', 'BEGIN:VEVENT',
    `UID:${shift.id}@one.plccone.org`, `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(shift.startsAt)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(`${department}: ${shift.title}`)}`,
    shift.location ? `LOCATION:${esc(shift.location)}` : '',
    shift.notes ? `DESCRIPTION:${esc(shift.notes)}` : '',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
  a.download = `${shift.title.replace(/[^\w ]+/g, '').trim() || 'shift'}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export default function TeamSchedule({ data, onSave }: { data: DepartmentDetail; onSave: Save }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('upcoming');
  const [form, setForm] = useState<{ shift: TeamShift | null } | null>(null);
  const me = data.me_id;
  const manage = data.canSchedule;
  const shifts = data.shifts;

  async function save(body: Record<string, unknown>, message: string, after?: () => void) {
    setBusy(true);
    setError('');
    try {
      await onSave(body, message);
      after?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const visible = useMemo(() => {
    const list = shifts || [];
    if (view === 'past') return list.filter(isPast).reverse();
    const ahead = list.filter((s) => !isPast(s));
    if (view === 'mine') return ahead.filter((s) => s.people.some((p) => p.userId === me && p.status !== 'DECLINED'));
    if (view === 'open') return ahead.filter((s) => filledCount(s) < s.slots);
    return ahead;
  }, [shifts, view, me]);

  const byDay = useMemo(() => {
    const groups = new Map<string, TeamShift[]>();
    for (const s of visible) groups.set(kampalaDay(s.startsAt), [...(groups.get(kampalaDay(s.startsAt)) || []), s]);
    return [...groups.entries()];
  }, [visible]);

  const ahead = (shifts || []).filter((s) => !isPast(s));
  const needsAnswer = ahead.filter((s) => s.people.some((p) => p.userId === me && p.status === 'ASSIGNED')).length;
  const openPlaces = ahead.reduce((n, s) => n + Math.max(0, s.slots - filledCount(s)), 0);
  const declined = ahead.reduce((n, s) => n + s.people.filter((p) => p.status === 'DECLINED').length, 0);

  if (shifts === undefined || shifts === null) {
    return (
      <section className="space-y-4">
        <p className="rounded-2xl bg-white p-5">
          The team schedule needs a one-time setup by an administrator (<code className="text-xs">plcc_department_shifts.sql</code>). Once that’s done, leaders can add shifts here.
        </p>
        <ActivityAssignments data={data} onSave={onSave} />
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">Team schedule</h2>
          <p className="text-sm text-gray-600">Who is serving when. Times are Uganda time (EAT).</p>
        </div>
        {manage && !form && (
          <button type="button" className={primary} onClick={() => setForm({ shift: null })}>
            <Plus size={16} aria-hidden /> Add a Rota
          </button>
        )}
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      {manage && form && (
        <ShiftForm
          data={data}
          shift={form.shift}
          busy={busy}
          onCancel={() => setForm(null)}
          onSubmit={(body, msg) => save(body, msg, () => setForm(null))}
        />
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Upcoming shifts" value={ahead.length} />
        <Stat label="My upcoming" value={ahead.filter((s) => s.people.some((p) => p.userId === me && p.status !== 'DECLINED')).length} />
        <Stat label="Open places" value={openPlaces} tone={openPlaces ? 'amber' : undefined} />
        {manage ? <Stat label="Can’t make it" value={declined} tone={declined ? 'red' : undefined} /> : <Stat label="Waiting for my answer" value={needsAnswer} tone={needsAnswer ? 'amber' : undefined} />}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Show">
        {([['upcoming', 'Upcoming'], ['mine', 'My shifts'], ['open', 'Needs people'], ['past', 'Past 2 weeks']] as const).map(([v, label]) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-bold ${view === v ? 'bg-[#0f3d2c] text-white' : 'border border-gray-200 bg-white text-[#0f3d2c]'}`}>
            {label}
          </button>
        ))}
      </div>

      {byDay.length === 0 && (
        <p className="rounded-2xl bg-white p-5 text-gray-700">
          {view === 'upcoming'
            ? manage ? 'No shifts yet. Add your first one, for example Sunday service, a weekly prayer watch or a rehearsal. You can repeat it every 1 to 12 weeks.' : 'Your leaders haven’t added any shifts yet.'
            : view === 'mine' ? 'You’re not on any upcoming shifts. Look under “Needs people” to sign up.'
            : view === 'open' ? 'Every upcoming shift has enough people.' : 'No shifts in the past two weeks.'}
        </p>
      )}

      {byDay.map(([day, list]) => (
        <div key={day} className="space-y-2">
          <h3 className="text-sm font-black uppercase tracking-wide text-gray-500">{fmtDay(list[0].startsAt)}</h3>
          <ul className="space-y-3">
            {list.map((s) => (
              <ShiftCard key={s.id} shift={s} data={data} busy={busy} manage={manage} me={me}
                onEdit={() => { setForm({ shift: s }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                onSave={save} />
            ))}
          </ul>
        </div>
      ))}

      <ActivityAssignments data={data} onSave={onSave} />
    </section>
  );
}

const Stat: React.FC<{ label: string; value: number; tone?: 'amber' | 'red' }> = ({ label, value, tone }) => (
  <div className={`rounded-2xl p-3 ${tone === 'red' ? 'bg-red-50' : tone === 'amber' ? 'bg-amber-50' : 'bg-white'}`}>
    <p className={`text-2xl font-black ${tone === 'red' ? 'text-red-800' : tone === 'amber' ? 'text-amber-900' : 'text-[#0f3d2c]'}`}>{value}</p>
    <p className="text-xs text-gray-600">{label}</p>
  </div>
);

function ShiftCard({ shift: s, data, busy, manage, me, onEdit, onSave }: {
  shift: TeamShift; data: DepartmentDetail; busy: boolean; manage: boolean; me: string;
  onEdit: () => void; onSave: (body: Record<string, unknown>, message: string, after?: () => void) => Promise<void>;
}) {
  const [assignTo, setAssignTo] = useState('');
  const [deleting, setDeleting] = useState(false);
  const past = isPast(s);
  const filled = filledCount(s);
  const mine = s.people.find((p) => p.userId === me);
  const open = filled < s.slots;
  const onTeam = Boolean(data.myRole);
  const ids = { shiftId: s.id };
  const candidates = (data.members || []).filter((m) => !s.people.some((p) => p.userId === m.userId && p.status !== 'DECLINED'));

  return (
    <li className={`rounded-2xl bg-white p-4 sm:p-5 ${mine && mine.status !== 'DECLINED' ? 'ring-2 ring-[#c9a35a]' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-lg font-black text-[#0f3d2c]">{s.title}</h4>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700">
            <span className="inline-flex items-center gap-1"><Clock size={14} aria-hidden /> {fmtTime(s.startsAt)}{s.endsAt ? `–${fmtTime(s.endsAt)}` : ''}</span>
            {s.location && <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden /> {s.location}</span>}
            {s.seriesId && <span className="inline-flex items-center gap-1 text-gray-500"><Repeat size={14} aria-hidden /> Recurring</span>}
          </p>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${open ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
          <Users size={13} aria-hidden /> {filled}/{s.slots} {open ? `· ${s.slots - filled} needed` : '· full'}
        </span>
      </div>
      {s.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-700">{s.notes}</p>}

      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="People on this shift">
        {s.people.length === 0 && <li className="text-sm text-gray-500">No one yet.</li>}
        {s.people.map((p) => (
          <li key={p.userId} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
            p.status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-900' : p.status === 'DECLINED' ? 'bg-red-50 text-red-800 line-through' : 'bg-amber-50 text-amber-900'}`}
            title={p.note || undefined}>
            {p.status === 'CONFIRMED' ? <Check size={12} aria-hidden /> : null}
            {p.userId === me ? 'You' : p.name}
            <span className="font-normal no-underline">{p.status === 'ASSIGNED' ? '· awaiting reply' : p.status === 'DECLINED' ? '· can’t make it' : p.signedUp ? '· signed up' : ''}</span>
            {manage && !past && (
              <button type="button" aria-label={`Take ${p.name} off this shift`} disabled={busy} className="ml-0.5 rounded-full p-0.5 hover:bg-black/5"
                onClick={() => void onSave({ ...ids, userId: p.userId, action: 'shift_unassign' }, 'Removed from shift')}>
                <X size={12} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      {manage && s.people.some((p) => p.status === 'DECLINED' && p.note) && (
        <ul className="mt-2 space-y-0.5 text-xs text-red-800">
          {s.people.filter((p) => p.status === 'DECLINED' && p.note).map((p) => <li key={p.userId}>{p.name}: “{p.note}”</li>)}
        </ul>
      )}

      {!past && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
          {mine?.status === 'ASSIGNED' && (
            <>
              <button type="button" className={primary} disabled={busy} onClick={() => void onSave({ ...ids, action: 'shift_respond', response: 'CONFIRMED' }, 'You’re confirmed')}>
                <Check size={16} aria-hidden /> Confirm
              </button>
              <button type="button" className={button} disabled={busy} onClick={() => {
                const note = window.prompt('Can’t make it? Add a short reason for your leader (optional):') ?? null;
                if (note !== null) void onSave({ ...ids, action: 'shift_respond', response: 'DECLINED', note }, 'Your leader will see you can’t make it');
              }}>Can’t make it</button>
            </>
          )}
          {mine?.status === 'DECLINED' && (
            <button type="button" className={button} disabled={busy} onClick={() => void onSave({ ...ids, action: 'shift_respond', response: 'CONFIRMED' }, 'You’re confirmed')}>I can make it after all</button>
          )}
          {mine?.status === 'CONFIRMED' && (
            <button type="button" className={button} disabled={busy} onClick={() => {
              if (window.confirm('Take yourself off this shift?')) void onSave({ ...ids, action: 'shift_unassign' }, 'You’ve left the shift');
            }}>Leave shift</button>
          )}
          {!mine && onTeam && open && (
            <button type="button" className={primary} disabled={busy} onClick={() => void onSave({ ...ids, action: 'shift_signup' }, 'You’re signed up')}>
              <UserPlus size={16} aria-hidden /> Sign me up
            </button>
          )}
          {mine && mine.status !== 'DECLINED' && (
            <button type="button" className={button} onClick={() => icsFor(s, data.department.name)}>
              <CalendarPlus size={16} aria-hidden /> Add to my calendar
            </button>
          )}
          {manage && (
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`assign-${s.id}`}>Assign someone</label>
              <select id={`assign-${s.id}`} value={assignTo} onChange={(e) => setAssignTo(e.target.value)} className="min-h-10 rounded-xl border border-gray-200 bg-white px-2 text-sm">
                <option value="">Assign someone…</option>
                {candidates.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
              </select>
              <button type="button" className={button} disabled={busy || !assignTo}
                onClick={() => void onSave({ ...ids, userId: assignTo, action: 'shift_assign' }, 'Assigned. They’ve been notified', () => setAssignTo(''))}>
                Assign
              </button>
              <button type="button" className={button} disabled={busy} onClick={onEdit} aria-label={`Edit ${s.title}`}><Pencil size={15} aria-hidden /></button>
              <button type="button" className={button} disabled={busy} aria-label={`Delete ${s.title}`} onClick={() => setDeleting(true)}><Trash2 size={15} aria-hidden /></button>
            </span>
          )}
        </div>
      )}
      {manage && deleting && (
        <div role="alertdialog" aria-label="Delete shift" className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-900">
          <span className="font-bold">Delete “{s.title}”?</span>
          <button type="button" className={button} disabled={busy} onClick={() => void onSave({ ...ids, action: 'shift_delete' }, 'Shift deleted', () => setDeleting(false))}>
            {s.seriesId ? 'Just this shift' : 'Delete'}
          </button>
          {s.seriesId && (
            <button type="button" className={button} disabled={busy} onClick={() => void onSave({ ...ids, action: 'shift_delete', scope: 'series' }, 'Shifts deleted', () => setDeleting(false))}>
              This and all following shifts
            </button>
          )}
          <button type="button" className={button} onClick={() => setDeleting(false)}>Keep it</button>
        </div>
      )}
    </li>
  );
}

function ShiftForm({ data, shift, busy, onCancel, onSubmit }: {
  data: DepartmentDetail; shift: TeamShift | null; busy: boolean;
  onCancel: () => void; onSubmit: (body: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const [interval, setIntervalWeeks] = useState(0);
  const start = shift ? kampalaParts(shift.startsAt) : null;
  const end = shift?.endsAt ? kampalaParts(shift.endsAt) : null;
  const today = kampalaParts(new Date().toISOString()).date;
  const activities = (data.activities || []).filter((a) => a.status === 'APPROVED' && Date.parse(a.startsAt) > Date.now());
  return (
    <form className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-[#0f3d2c]/15" onSubmit={(event) => {
      event.preventDefault();
      const f = Object.fromEntries(new FormData(event.currentTarget));
      const extraShifts = Number(f.repeatWeeks || 0);
      void onSubmit({ ...f, shiftId: shift?.id, action: 'shift_save' }, shift ? 'Shift updated' : extraShifts ? `Added ${extraShifts + 1} shifts` : 'Shift added');
    }}>
      <h3 className="text-lg font-black">{shift ? 'Edit shift' : 'Add a Rota'}</h3>
      <label className="block text-sm font-bold">What is the duty?
        <input className={input} name="title" required maxLength={120} defaultValue={shift?.title} list="shift-suggestions" placeholder="e.g. Sunday 1st service" />
        <datalist id="shift-suggestions">{SUGGESTED.map((t) => <option key={t} value={t} />)}</datalist>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-bold">Date<input className={input} name="date" type="date" required min={shift ? undefined : today} defaultValue={start?.date} /></label>
        <label className="block text-sm font-bold">Starts<input className={input} name="start" type="time" required defaultValue={start?.time} /></label>
        <label className="block text-sm font-bold">Ends (optional)<input className={input} name="end" type="time" defaultValue={end?.time} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-bold">Place (optional)<input className={input} name="location" maxLength={120} defaultValue={shift?.location} placeholder="e.g. Main hall, Altar, Gate" /></label>
        <label className="block text-sm font-bold">People needed<input className={input} name="slots" type="number" min={1} max={50} required defaultValue={shift?.slots ?? 2} /></label>
      </div>
      {!shift && (
        <>
          <label className="block text-sm font-bold">Repeat
            <select className={input} value={interval} onChange={(event) => setIntervalWeeks(Number(event.target.value))}>
              <option value="0">Just this once</option>
              <option value="1">Weekly</option>
              <option value="2">Every 2 weeks (biweekly)</option>
              {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 3}>Every {i + 3} weeks</option>)}
            </select>
          </label>
          {interval > 0 && (
            <>
              <input type="hidden" name="intervalWeeks" value={interval} />
              <label className="block text-sm font-bold">Total shifts (including the first)
                <select className={input} name="repeatWeeks" defaultValue="3">
                  {Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 1}>{i + 2} shifts</option>)}
                </select>
              </label>
              <p className="text-sm text-gray-500">Shifts more than 120 days away will appear closer to their dates.</p>
            </>
          )}
        </>
      )}
      {activities.length > 0 && (
        <label className="block text-sm font-bold">For an approved activity (optional)
          <select className={input} name="activityId" defaultValue={shift?.activityId || ''}>
            <option value="">Not linked</option>
            {activities.map((a) => <option key={a.id} value={a.id}>{a.title} · {fmtDay(a.startsAt)}</option>)}
          </select>
        </label>
      )}
      <label className="block text-sm font-bold">Notes for the team (optional)
        <textarea className={input} name="notes" rows={3} maxLength={2000} defaultValue={shift?.notes} placeholder="What to bring, dress code, who to report to…" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={busy}>{shift ? 'Save changes' : 'Add shift'}</button>
        <button type="button" className={button} onClick={onCancel}>Cancel</button>
      </div>
      {shift?.seriesId && <p className="text-xs text-gray-500">Changes apply to this shift only.</p>}
    </form>
  );
}

/** The older feature: duties on pastor-approved activities. Only shown when there is something to show. */
function ActivityAssignments({ data, onSave }: { data: DepartmentDetail; onSave: Save }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<TeamAssignment | null>(null);
  const [activityId, setActivityId] = useState('');
  const activities = (data.activities || []).filter((activity) => activity.status === 'APPROVED');
  const upcoming = activities.filter((activity) => Date.parse(activity.startsAt) > Date.now());
  const selected = upcoming.find((activity) => activity.id === activityId);
  const initial = selected ? kampalaParts(editing?.reportingAt || selected.startsAt) : null;
  const names = new Map(data.members?.map((member) => [member.userId, member.name]));
  if (!data.assignments || (!data.assignments.length && !(data.canSchedule && upcoming.length))) return null;

  async function save(body: Record<string, unknown>, message: string, after?: () => void) {
    setBusy(true);
    setError('');
    try {
      await onSave(body, message);
      after?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 border-t border-gray-200 pt-5">
      <h2 className="text-lg font-black">Duties for approved activities</h2>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      {data.canSchedule && upcoming.length > 0 && (
        <form className="space-y-3 rounded-2xl bg-white p-5" onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          void save({ ...fields, activityId, assignmentId: editing?.id, action: 'assignment_save' }, 'Assignment saved', () => { setEditing(null); setActivityId(''); });
        }}>
          <label className="block text-sm font-bold">Activity
            <select className={input} value={activityId} onChange={(event) => { setEditing(null); setActivityId(event.target.value); }}>
              <option value="">Choose an activity</option>
              {upcoming.map((activity) => <option key={activity.id} value={activity.id}>{activity.title} · {fmtDay(activity.startsAt)}</option>)}
            </select>
          </label>
          {initial && (
            <fieldset key={editing?.id || activityId} disabled={busy} className="space-y-3">
              <label className="block text-sm font-bold">Team member
                {editing ? <><input type="hidden" name="userId" value={editing.userId} /><span className="block">{names.get(editing.userId)}</span></> : (
                  <select className={input} name="userId" required>
                    <option value="">Choose a team member</option>
                    {data.members?.filter((m) => !data.assignments?.some((a) => a.activityId === activityId && a.userId === m.userId)).map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                  </select>
                )}
              </label>
              <label className="block text-sm font-bold">Duty<input className={input} name="duty" required maxLength={120} defaultValue={editing?.duty} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-bold">Reporting date<input className={input} name="date" type="date" required defaultValue={initial.date} /></label>
                <label className="text-sm font-bold">Reporting time<input className={input} name="time" type="time" required defaultValue={initial.time} /></label>
              </div>
              <label className="block text-sm font-bold">Instructions<textarea className={input} name="instructions" maxLength={2000} defaultValue={editing?.instructions} /></label>
              <button className={primary}>Save assignment</button>
            </fieldset>
          )}
        </form>
      )}
      <ul className="space-y-3">
        {data.assignments.map((a) => {
          const activity = activities.find((item) => item.id === a.activityId);
          const canRespond = a.userId === data.me_id && upcoming.some((item) => item.id === a.activityId);
          const ids = { assignmentId: a.id, activityId: a.activityId, userId: a.userId };
          return (
            <li key={a.id} className="space-y-1 rounded-2xl bg-white p-4">
              <p className="font-black">{a.duty}{activity ? ` · ${activity.title}` : ''}</p>
              <p className="text-sm">Report {fmtDay(a.reportingAt)} at {fmtTime(a.reportingAt)}{data.canSchedule ? ` · ${names.get(a.userId) || 'Team member'}` : ''} · {a.response === 'PENDING' ? 'Awaiting response' : a.response === 'CONFIRMED' ? 'Confirmed' : 'Declined'}</p>
              {a.instructions && <p className="whitespace-pre-wrap text-sm">{a.instructions}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                {canRespond && (['CONFIRMED', 'DECLINED'] as const).map((r) => (
                  <button key={r} type="button" className={button} disabled={busy || a.response === r} onClick={() => void save({ ...ids, action: 'assignment_respond', response: r }, 'Response saved')}>{r === 'CONFIRMED' ? 'Confirm' : 'Decline'}</button>
                ))}
                {data.canSchedule && upcoming.some((item) => item.id === a.activityId) && (
                  <button type="button" className={button} disabled={busy} onClick={() => { setEditing(a); setActivityId(a.activityId); }}>Edit</button>
                )}
                {data.canSchedule && (
                  <button type="button" className={button} disabled={busy} onClick={() => { if (window.confirm('Remove this assignment?')) void save({ ...ids, action: 'assignment_remove' }, 'Assignment removed'); }}>Remove</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
