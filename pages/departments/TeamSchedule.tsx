import React, { useState } from 'react';
import { fmtDay, fmtTime, kampalaParts, type DepartmentDetail, type TeamAssignment } from '../../lib/departments';

const button = 'rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold';
const input = 'block w-full rounded-xl border border-gray-200 bg-white p-2';
const responseLabels = { PENDING: 'Awaiting response', CONFIRMED: 'Confirmed', DECLINED: 'Declined' };

export default function TeamSchedule({ data, onSave }: {
  data: DepartmentDetail;
  onSave: (body: Record<string, unknown>, message?: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<TeamAssignment | null>(null);
  const [activityId, setActivityId] = useState('');
  const activities = (data.activities || []).filter((activity) => activity.status === 'APPROVED');
  const upcoming = activities.filter((activity) => Date.parse(activity.startsAt) > Date.now());
  const selected = upcoming.find((activity) => activity.id === activityId);
  const initial = selected ? kampalaParts(editing?.reportingAt || selected.startsAt) : null;
  const names = new Map(data.members?.map((member) => [member.userId, member.name]));
  const dutyLabel = data.department.slug === 'ushering-protocol' ? 'Station or duty'
    : data.department.slug === 'media' ? 'Production assignment'
    : data.department.slug === 'worship' ? 'Vocal or instrument part' : 'Duty';
  const notesLabel = data.department.slug === 'media' ? 'Rundown, slides, and equipment notes'
    : data.department.slug === 'worship' ? 'Rehearsal notes, setlist, and chart links' : 'Instructions';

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

  if (!data.assignments) return <p className="rounded-2xl bg-white p-5">Team scheduling is awaiting setup.</p>;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-black">Team schedule</h2>
      <p className="text-sm text-gray-600">Reporting times are shown in Uganda time (EAT).</p>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      {data.canSchedule && upcoming.length > 0 && (
        <form className="space-y-3 rounded-2xl bg-white p-5" onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          void save({ ...fields, activityId, assignmentId: editing?.id, action: 'assignment_save' }, 'Assignment saved', () => {
            setEditing(null);
            setActivityId('');
          });
        }}>
          <h3 className="font-bold">{editing ? 'Edit assignment' : 'Assign a team member'}</h3>
          <label className="block">Activity
            <select className={input} value={activityId} onChange={(event) => { setEditing(null); setActivityId(event.target.value); }}>
              <option value="">Choose an activity</option>
              {upcoming.map((activity) => <option key={activity.id} value={activity.id}>{activity.title} · {fmtDay(activity.startsAt)}</option>)}
            </select>
          </label>
          {initial && (
            <fieldset key={editing?.id || activityId} disabled={busy} className="space-y-3">
              <label className="block">Team member
                {editing ? <><input type="hidden" name="userId" value={editing.userId} /><span className="block">{names.get(editing.userId)}</span></> : (
                  <select className={input} name="userId" required>
                    <option value="">Choose a team member</option>
                    {data.members?.filter((member) => !data.assignments?.some((assignment) => assignment.activityId === activityId && assignment.userId === member.userId))
                      .map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
                  </select>
                )}
              </label>
              <label className="block">{dutyLabel}<input className={input} name="duty" required maxLength={120} defaultValue={editing?.duty} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label>Reporting date<input className={input} name="date" type="date" required defaultValue={initial.date} /></label>
                <label>Reporting time<input className={input} name="time" type="time" required defaultValue={initial.time} /></label>
              </div>
              <label className="block">{notesLabel}<textarea className={input} name="instructions" maxLength={2000} defaultValue={editing?.instructions} /></label>
              <button className={button + ' bg-[#0f3d2c] text-white'}>Save assignment</button>
              {editing && <button type="button" className={button + ' ml-2'} onClick={() => { setEditing(null); setActivityId(''); }}>Cancel edit</button>}
            </fieldset>
          )}
        </form>
      )}
      {!data.assignments.length && <p className="rounded-2xl bg-white p-5">No assignments to show.</p>}
      <ul className="space-y-3">
        {data.assignments.map((assignment) => {
          const activity = activities.find((item) => item.id === assignment.activityId);
          const canRespond = assignment.userId === data.me_id && upcoming.some((item) => item.id === assignment.activityId);
          const ids = { assignmentId: assignment.id, activityId: assignment.activityId, userId: assignment.userId };
          return (
            <li key={assignment.id} className="space-y-2 rounded-2xl bg-white p-5">
              <h3 className="font-black">{assignment.duty}</h3>
              {activity && <p>{activity.title}{activity.location ? ` · ${activity.location}` : ''}</p>}
              <p className="text-sm">Report {fmtDay(assignment.reportingAt)} at {fmtTime(assignment.reportingAt)}</p>
              <p className="text-sm">{data.canSchedule ? `${names.get(assignment.userId) || 'Team member'} · ` : ''}{responseLabels[assignment.response]}</p>
              {assignment.instructions && <p className="whitespace-pre-wrap break-words text-sm">{assignment.instructions}</p>}
              <div className="flex flex-wrap gap-2">
                {canRespond && (['CONFIRMED', 'DECLINED'] as const).map((response) => (
                  <button key={response} type="button" className={button} disabled={busy || assignment.response === response}
                    onClick={() => void save({ ...ids, action: 'assignment_respond', response }, 'Response saved')}>
                    {response === 'CONFIRMED' ? 'Confirm' : 'Decline'}
                  </button>
                ))}
                {data.canSchedule && upcoming.some((item) => item.id === assignment.activityId) && (
                  <button type="button" className={button} disabled={busy} onClick={() => {
                    setEditing(assignment);
                    setActivityId(assignment.activityId);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}>Edit</button>
                )}
                {data.canSchedule && (
                  <button type="button" className={button} disabled={busy} onClick={() => {
                    if (window.confirm('Remove this assignment?')) void save({ ...ids, action: 'assignment_remove' }, 'Assignment removed', () => {
                      if (editing?.id === assignment.id) { setEditing(null); setActivityId(''); }
                    });
                  }}>Remove</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
