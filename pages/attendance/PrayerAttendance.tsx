/**
 * Prayer Attendance (Dec 2026) — how many joined each Ka Link prayer call, the busiest times,
 * weekly trend per room, and new members who haven't joined a call yet (with follow-up).
 * Data: /api/vault?resource=prayer-attendance (Super Admin, Pastor, Admin, Ka Link Admins).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download, HandHeart, Loader2, RefreshCw, UserCheck } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import {
  busiestSlots,
  dayName,
  eatDateTime,
  heatHours,
  heatLevel,
  hourLabel,
  toCsv,
  trendSeries,
  type HeatCell,
  type TrendRow,
} from '../../lib/prayerAttendanceView';

type Session = { id: string; room: string; startedAt: string; endedAt: string | null; attendees: number; avgMinutes: number };
type Summary = {
  days: number;
  totals: { sessions: number; uniqueAttendees: number; avgPerSession: number; avgMinutes: number };
  sessions: Session[];
  heatmap: HeatCell[];
  trend: TrendRow[];
};
type Person = { name: string; joined_at: string; left_at: string | null; minutes: number };
type NewMember = {
  user_id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  joined_at: string;
  admitted_at: string | null;
  assigned_to: string | null;
  assigned_to_name: string | null;
  contacted_at: string | null;
  note: string | null;
};
type Leader = { id: string; name: string };

const API = '/api/vault?resource=prayer-attendance';
const SHADES = ['bg-gray-50 text-gray-300', 'bg-[#e7efe9] text-[#1d372c]', 'bg-[#bcd5c4] text-[#0d1a14]', 'bg-[#5f9271] text-white', 'bg-[#1d372c] text-gold'];

function errorText(err: any, fallback: string): string {
  if (err instanceof ApiError && err.body && typeof err.body === 'object') return String((err.body as any).error || fallback);
  return err?.message || fallback;
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const Card: React.FC<{ title: string; children: React.ReactNode; action?: React.ReactNode }> = ({ title, children, action }) => (
  <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-lg font-black text-[#0d1a14]">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

const PrayerAttendancePage: React.FC = () => {
  const [days, setDays] = useState(7);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [openSession, setOpenSession] = useState<string | null>(null);
  const [people, setPeople] = useState<Record<string, Person[] | 'loading'>>({});

  const [newDays, setNewDays] = useState(30);
  const [members, setMembers] = useState<NewMember[] | null>(null);
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await apiFetch<Summary>(`${API}&view=summary&days=${days}`, { method: 'GET' }));
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) setDenied(true);
      setError(errorText(err, 'Could not load the report.'));
    } finally {
      setLoading(false);
    }
  }, [days]);

  const loadMembers = useCallback(async () => {
    try {
      const d = await apiFetch<{ people: NewMember[]; leaders: Leader[] }>(`${API}&view=not-joined&days=${newDays}`, { method: 'GET' });
      setMembers(d.people);
      setLeaders(d.leaders);
    } catch {
      setMembers([]);
    }
  }, [newDays]);

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!denied) void loadMembers();
  }, [loadMembers, denied]);

  const toggleSession = async (id: string) => {
    if (openSession === id) return setOpenSession(null);
    setOpenSession(id);
    if (people[id]) return;
    setPeople((p) => ({ ...p, [id]: 'loading' }));
    try {
      const d = await apiFetch<{ people: Person[] }>(`${API}&view=session&id=${id}`, { method: 'GET' });
      setPeople((p) => ({ ...p, [id]: d.people }));
    } catch {
      setPeople((p) => ({ ...p, [id]: [] }));
    }
  };

  const act = async (userId: string, body: Record<string, unknown>) => {
    setBusy(userId);
    try {
      await apiFetch(API, { method: 'POST', body: JSON.stringify({ userId, ...body }) });
      await loadMembers();
    } catch (err) {
      alert(errorText(err, 'Could not save the follow-up.'));
    } finally {
      setBusy(null);
      setNoteFor(null);
      setNoteText('');
    }
  };

  const hours = useMemo(() => heatHours(summary?.heatmap || []), [summary]);
  const maxAvg = useMemo(() => Math.max(0, ...(summary?.heatmap || []).map((c) => c.avg)), [summary]);
  const trend = useMemo(() => trendSeries(summary?.trend || []), [summary]);
  const trendMax = Math.max(1, ...trend.rooms.flatMap((r) => r.values));

  if (denied) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-xl font-black">Prayer Attendance</h1>
        <p className="mt-2 text-gray-600">This report is for Pastors, Admins and Ka Link Admins.</p>
      </div>
    );
  }

  const t = summary?.totals;
  const pending = (members || []).filter((m) => !m.contacted_at);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6" data-testid="prayer-attendance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/attendance/dashboard" className="mb-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#1d372c]">
            <ArrowLeft size={16} /> Attendance
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-black text-[#0d1a14]">
            <HandHeart size={24} /> Prayer Attendance
          </h1>
          <p className="mt-1 text-sm text-gray-500">Ka Link prayer calls. Times are Uganda time.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="min-h-[44px] rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            aria-label="Date range"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button
            type="button"
            onClick={() => {
              void load();
              void loadMembers();
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0d1a14] px-3 py-2 text-sm font-bold text-gold"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {error ? <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">{error}</div> : null}

      {loading && !summary ? (
        <div className="flex items-center justify-center gap-2 py-16 text-gray-500">
          <Loader2 className="animate-spin" size={22} /> Loading…
        </div>
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Prayer calls', value: t?.sessions ?? 0 },
              { label: 'People who joined', value: t?.uniqueAttendees ?? 0 },
              { label: 'Average per call', value: t?.avgPerSession ?? 0 },
              { label: 'Average minutes stayed', value: t?.avgMinutes ?? 0 },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl border border-gray-200 bg-white px-4 py-4 shadow-sm">
                <p className="text-2xl font-black text-[#0d1a14]">{Number(c.value).toLocaleString()}</p>
                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{c.label}</p>
              </div>
            ))}
          </div>

          <Card title="Busiest times">
            {summary.heatmap.length ? (
              <>
                <ul className="mb-4 flex flex-wrap gap-2">
                  {busiestSlots(summary.heatmap).map((c) => (
                    <li key={`${c.dow}-${c.hour}`} className="rounded-full bg-[#e7efe9] px-3 py-1 text-sm font-bold text-[#1d372c]">
                      {dayName(c.dow)} {hourLabel(c.hour)} · {c.avg} avg
                    </li>
                  ))}
                </ul>
                <div className="overflow-x-auto">
                  <table className="text-xs" aria-label="Average people per call by day and hour">
                    <thead>
                      <tr>
                        <th />
                        {hours.map((h) => (
                          <th key={h} className="px-1 pb-1 font-bold text-gray-500">
                            {hourLabel(h)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                        <tr key={d}>
                          <th className="pr-2 text-left font-bold text-gray-500">{dayName(d)}</th>
                          {hours.map((h) => {
                            const cell = summary.heatmap.find((c) => c.dow === d && c.hour === h);
                            return (
                              <td key={h} className="p-0.5">
                                <div
                                  className={`grid h-8 min-w-[2.4rem] place-items-center rounded-md font-bold ${SHADES[heatLevel(cell?.avg || 0, maxAvg)]}`}
                                  title={cell ? `${cell.avg} average over ${cell.sessions} call(s)` : 'No calls'}
                                >
                                  {cell ? cell.avg : '·'}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="text-sm text-gray-500">No prayer calls in this period.</p>
            )}
          </Card>

          {trend.rooms.length ? (
            <Card title="Weekly trend (top rooms)">
              <div className="space-y-4">
                {trend.rooms.map((r) => (
                  <div key={r.room}>
                    <p className="mb-1 text-sm font-bold">{r.room}</p>
                    <div className="flex h-20 items-end gap-1">
                      {r.values.map((v, i) => (
                        <div key={trend.weeks[i]} className="flex flex-1 flex-col items-center justify-end">
                          <span className="text-[10px] font-bold text-gray-500">{v || ''}</span>
                          <div className="w-full rounded-t bg-[#5f9271]" style={{ height: `${(v / trendMax) * 56 + (v ? 4 : 0)}px` }} />
                        </div>
                      ))}
                    </div>
                    <div className="mt-1 flex gap-1">
                      {trend.weeks.map((w) => (
                        <span key={w} className="flex-1 text-center text-[10px] text-gray-400">
                          {w.slice(5)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-400">Total joins per week (week starting Monday).</p>
            </Card>
          ) : null}

          <Card
            title="Prayer calls"
            action={
              summary.sessions.length ? (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-sm font-bold text-[#1d372c]"
                  onClick={() =>
                    download(
                      `prayer-calls-${days}-days.csv`,
                      toCsv(
                        ['Room', 'Started (Uganda time)', 'Ended (Uganda time)', 'People', 'Average minutes'],
                        summary.sessions.map((s) => [s.room, eatDateTime(s.startedAt), eatDateTime(s.endedAt), s.attendees, s.avgMinutes])
                      )
                    )
                  }
                >
                  <Download size={16} /> CSV
                </button>
              ) : null
            }
          >
            {summary.sessions.length ? (
              <ul className="divide-y divide-gray-100">
                {summary.sessions.map((s) => {
                  const list = people[s.id];
                  return (
                    <li key={s.id}>
                      <button type="button" onClick={() => void toggleSession(s.id)} className="flex w-full items-center gap-3 py-3 text-left" aria-expanded={openSession === s.id}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">{s.room}</span>
                          <span className="block text-xs text-gray-500">
                            {eatDateTime(s.startedAt)}
                            {s.endedAt ? '' : ' · live now'}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block font-black">{s.attendees}</span>
                          <span className="block text-xs text-gray-500">{s.avgMinutes} min avg</span>
                        </span>
                      </button>
                      {openSession === s.id ? (
                        <div className="mb-3 rounded-xl bg-gray-50 p-3 text-sm">
                          {list === 'loading' ? (
                            <Loader2 className="animate-spin" size={16} />
                          ) : list && list.length ? (
                            <ul className="space-y-1">
                              {list.map((p, i) => (
                                <li key={i} className="flex justify-between gap-3">
                                  <span className="truncate">{p.name}</span>
                                  <span className="shrink-0 text-gray-500">{p.minutes} min</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-gray-500">No one recorded.</p>
                          )}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-gray-500">No prayer calls in this period.</p>
            )}
          </Card>
        </>
      ) : null}

      <Card
        title="New members who haven't joined a call"
        action={
          <div className="flex items-center gap-2">
            <select
              className="min-h-[40px] rounded-xl border border-gray-200 px-2 text-sm font-bold"
              value={newDays}
              onChange={(e) => setNewDays(Number(e.target.value))}
              aria-label="Joined within"
            >
              <option value={7}>Joined last 7 days</option>
              <option value={30}>Joined last 30 days</option>
              <option value={90}>Joined last 90 days</option>
            </select>
            {members?.length ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-sm font-bold text-[#1d372c]"
                onClick={() =>
                  download(
                    `not-yet-joined-${newDays}-days.csv`,
                    toCsv(
                      ['Name', 'Phone', 'Email', 'Joined', 'Admitted', 'Follow-up by', 'Contacted', 'Note'],
                      members.map((m) => [m.name, m.phone, m.email, eatDateTime(m.joined_at), eatDateTime(m.admitted_at), m.assigned_to_name, eatDateTime(m.contacted_at), m.note])
                    )
                  )
                }
              >
                <Download size={16} /> CSV
              </button>
            ) : null}
          </div>
        }
      >
        {members === null ? (
          <Loader2 className="animate-spin" size={18} />
        ) : members.length ? (
          <>
            <p className="mb-2 text-sm text-gray-500">
              {pending.length} still to contact · {members.length - pending.length} contacted
            </p>
            <ul className="divide-y divide-gray-100">
              {members.map((m) => (
                <li key={m.user_id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold">{m.name || 'Member'}</p>
                      <p className="text-xs text-gray-500">
                        {m.phone ? <a href={`tel:${m.phone}`} className="underline">{m.phone}</a> : m.email || 'No phone'}
                        {' · '}joined {eatDateTime(m.joined_at)}
                      </p>
                    </div>
                    {m.contacted_at ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e7efe9] px-2 py-1 text-xs font-bold text-[#1d372c]">
                        <UserCheck size={14} /> Contacted {eatDateTime(m.contacted_at)}
                      </span>
                    ) : null}
                  </div>
                  {m.note ? <p className="text-sm text-gray-600">“{m.note}”</p> : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="min-h-[40px] rounded-xl border border-gray-200 px-2 text-sm"
                      value={m.assigned_to || ''}
                      disabled={busy === m.user_id}
                      onChange={(e) => void act(m.user_id, { action: 'assign', assignedTo: e.target.value || null })}
                      aria-label={`Follow-up leader for ${m.name || 'member'}`}
                    >
                      <option value="">Assign follow-up…</option>
                      {leaders.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                    {m.contacted_at ? (
                      <button type="button" disabled={busy === m.user_id} onClick={() => void act(m.user_id, { action: 'reopen' })} className="min-h-[40px] rounded-xl border border-gray-200 px-3 text-sm font-bold">
                        Reopen
                      </button>
                    ) : noteFor === m.user_id ? (
                      <div className="flex w-full flex-wrap gap-2">
                        <input
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          maxLength={500}
                          placeholder="Note (optional), e.g. called, will join Morning Glory"
                          className="min-h-[40px] flex-1 rounded-xl border border-gray-200 px-3 text-sm"
                        />
                        <button type="button" disabled={busy === m.user_id} onClick={() => void act(m.user_id, { action: 'contacted', note: noteText })} className="min-h-[40px] rounded-xl bg-[#0d1a14] px-3 text-sm font-bold text-gold">
                          Save
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setNoteFor(m.user_id)} className="min-h-[40px] rounded-xl bg-[#0d1a14] px-3 text-sm font-bold text-gold">
                        Mark contacted
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-gray-500">Everyone who joined in this period has been in a Ka Link call.</p>
        )}
      </Card>
    </div>
  );
};

export default PrayerAttendancePage;
