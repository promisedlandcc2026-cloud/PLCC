/**
 * Pop-up announcements (Dec 11 2026) — leaders publish without going through the developer.
 * Church leadership / Administration → whole church (any app incl. website);
 * a department's Head / Assistant Head → their department. The server enforces who can send what.
 * Routes: /communication/pop-ups (menu, leaders) and /departments/pop-ups (link from department pages).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Loader2, Megaphone, Pencil, Plus, StopCircle, Users, X } from 'lucide-react';
import { getAuthHeaders, parseApiJson } from '../../lib/api';
import {
  POPUP_PLATFORMS,
  POPUP_PLATFORM_LABELS,
  churchTimeToIso,
  formatChurchTime,
  isoToChurchTime,
  type PopupPlatform,
  type PopupTranslations,
} from '../../lib/popupAnnouncements';
import { EVENT_BUTTON_LABELS, LINK_BUTTON_LABELS } from '../../components/common/AnnouncementLinks';

const API = '/api/vault?resource=popups';

type Announcement = {
  id: string;
  title: string;
  body: string;
  signature: string | null;
  audience_department_id: string | null;
  platforms: PopupPlatform[];
  starts_at: string;
  ends_at: string;
  must_answer: boolean;
  volunteer_form: boolean;
  translations?: PopupTranslations | null;
  rsvp_event_id?: string | null;
  button_label?: string | null;
  link_url?: string | null;
  ended_at: string | null;
  live: boolean;
  audienceName: string;
  createdByName: string;
  counts: { registered: number; declined: number; acknowledged: number };
};
type Manage = {
  ok: true;
  setupNeeded?: boolean;
  message?: string;
  canChurchWide: boolean;
  canPublish: boolean;
  canTranslate?: boolean;
  canAutoTranslate?: boolean;
  canLinkRsvp?: boolean;
  canChooseButton?: boolean;
  rsvpEvents?: { id: string; name: string; date: string }[];
  departments: { id: string; name: string }[];
  announcements: Announcement[];
};
type ResponseRow = {
  id: string;
  answer: 'acknowledged' | 'declined' | 'registered';
  form: { name: string; phone: string; email: string; departments: string[]; availability: string; notes: string } | null;
  source: string | null;
  created_at: string;
  accountName: string;
};

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: await getAuthHeaders() });
  const data = await parseApiJson<any>(res);
  if (!res.ok || data?.ok === false) throw new Error(data?.error || 'Something went wrong. Please try again.');
  return data as T;
}

type Draft = {
  id?: string;
  title: string;
  body: string;
  signature: string;
  audience: string; // 'everyone' or department id
  platforms: PopupPlatform[];
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  mustAnswer: boolean;
  volunteerForm: boolean;
  translations: { lg: { title: string; body: string; signature: string }; sw: { title: string; body: string; signature: string } };
  /** '' = none; otherwise "Register" opens this event's RSVP page. */
  rsvpEventId: string;
  /** Main button: just "I've read this", the volunteer form, an RSVP / sign-up page, or a link. */
  buttonKind: ButtonKind;
  buttonLabel: string;
  linkUrl: string;
};

type ButtonKind = 'read' | 'form' | 'rsvp' | 'link';
const FORM_LABELS = ['Register to volunteer', 'Sign up', 'Volunteer', 'Register'];
const RSVP_LABELS = ['Register to volunteer', ...EVENT_BUTTON_LABELS];
const DEFAULT_LABEL: Record<ButtonKind, string> = { read: '', form: 'Register to volunteer', rsvp: 'RSVP now', link: 'Learn more' };

const emptyText = () => ({ title: '', body: '', signature: '' });

function blankDraft(m: Manage | null): Draft {
  const now = isoToChurchTime(new Date().toISOString());
  const week = isoToChurchTime(new Date(Date.now() + 7 * 86400_000).toISOString());
  const churchWide = Boolean(m?.canChurchWide);
  return {
    title: '',
    body: '',
    signature: churchWide ? 'PLCC Church Administration' : '',
    audience: churchWide ? 'everyone' : m?.departments[0]?.id || '',
    platforms: churchWide ? [...POPUP_PLATFORMS] : ['canaan', 'kalink', 'tribes'],
    startDate: now.date,
    startTime: now.time,
    endDate: week.date,
    endTime: '22:00',
    mustAnswer: true,
    volunteerForm: false,
    translations: { lg: emptyText(), sw: emptyText() },
    rsvpEventId: '',
    buttonKind: 'read',
    buttonLabel: '',
    linkUrl: '',
  };
}

function draftFrom(a: Announcement): Draft {
  const s = isoToChurchTime(a.starts_at);
  const e = isoToChurchTime(a.ends_at);
  return {
    id: a.id,
    title: a.title,
    body: a.body,
    signature: a.signature || '',
    audience: a.audience_department_id || 'everyone',
    platforms: a.platforms,
    startDate: s.date,
    startTime: s.time,
    endDate: e.date,
    endTime: e.time,
    mustAnswer: a.must_answer,
    volunteerForm: a.volunteer_form,
    translations: {
      lg: { ...emptyText(), ...(a.translations?.lg || {}) },
      sw: { ...emptyText(), ...(a.translations?.sw || {}) },
    },
    rsvpEventId: a.rsvp_event_id || '',
    buttonKind: a.link_url ? 'link' : a.rsvp_event_id ? 'rsvp' : a.volunteer_form ? 'form' : 'read',
    buttonLabel: a.button_label || (a.rsvp_event_id && a.volunteer_form ? 'Register to volunteer' : ''),
    linkUrl: a.link_url || '',
  };
}

function csvEscape(v: unknown) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function PopupAnnouncementsAdmin() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Manage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const openId = params.get('id');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await call<Manage>(`${API}&action=manage`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(''), 4000);
    return () => window.clearTimeout(t);
  }, [flash]);

  const save = async () => {
    if (!draft) return;
    if (draft.buttonKind === 'rsvp' && !draft.rsvpEventId) return setError('Choose the event whose RSVP / sign-up page the button opens.');
    if (draft.buttonKind === 'link' && !draft.linkUrl.trim()) return setError('Paste the link the button opens.');
    const startsAt = churchTimeToIso(draft.startDate, draft.startTime);
    const endsAt = churchTimeToIso(draft.endDate, draft.endTime);
    if (!startsAt || !endsAt) return setError('Choose a start and end date and time.');
    setBusy(true);
    setError('');
    try {
      await call(API, {
        method: 'POST',
        body: JSON.stringify({
          action: draft.id ? 'update' : 'create',
          id: draft.id,
          title: draft.title,
          body: draft.body,
          signature: draft.signature,
          audience: draft.audience === 'everyone' ? { kind: 'everyone' } : { kind: 'department', departmentId: draft.audience },
          platforms: draft.audience === 'everyone' ? draft.platforms : draft.platforms.filter((p) => p !== 'website'),
          startsAt,
          endsAt,
          mustAnswer: draft.mustAnswer,
          // One main action; "volunteer" wording on an RSVP page keeps the volunteer look.
          volunteerForm: draft.buttonKind === 'form' || (draft.buttonKind === 'rsvp' && /volunteer/i.test(draft.buttonLabel)),
          translations: draft.translations,
          rsvpEventId: draft.buttonKind === 'rsvp' ? draft.rsvpEventId || null : null,
          linkUrl: draft.buttonKind === 'link' ? draft.linkUrl : '',
          buttonLabel: draft.buttonKind === 'read' ? '' : draft.buttonLabel,
        }),
      });
      setFlash(draft.id ? 'Announcement updated' : 'Announcement published');
      setDraft(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const end = async (a: Announcement) => {
    if (!window.confirm(`Stop showing "${a.title}" now? People won't see it again and sign-ups stop.`)) return;
    setBusy(true);
    try {
      await call(API, { method: 'POST', body: JSON.stringify({ action: 'end', id: a.id }) });
      setFlash('Announcement ended');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <div className="flex justify-center py-24 text-gray-400"><Loader2 className="animate-spin" aria-label="Loading" /></div>;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-6 text-[#0d1a14]">
      <header className="rounded-3xl bg-gradient-to-br from-[#1d4a35] via-[#1d372c] to-[#16251f] px-6 py-7 text-white">
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.28em] text-[#E8D8B2]"><Megaphone size={15} /> Pop-up announcements</p>
        <h1 className="mt-2 text-3xl font-bold" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>Tell the church, straight away</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/85">
          Your announcement pops up when people open PLCC ONE, Ka Link, Tribes or the website. It switches off on its own at the end time.
          Church leadership can send to the whole church; a department Head or Assistant Head can send to their department.
        </p>
        {data?.canPublish && !draft && (
          <button type="button" onClick={() => setDraft(blankDraft(data))} className="mt-4 inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-[#E4C98F] px-5 font-bold text-[#16251f]">
            <Plus size={18} /> New announcement
          </button>
        )}
      </header>

      {flash && <p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{flash}</p>}
      {error && <p role="alert" className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
      {data?.setupNeeded && <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{data.message}</p>}
      {data && !data.canPublish && (
        <p className="mt-4 rounded-2xl border border-gray-100 bg-white px-4 py-4 text-sm text-gray-600">
          Pop-up announcements are sent by church leadership, the Administration department, and department Heads and Assistant Heads.
          If you lead a department and don’t see the option, ask an admin to check your role in Departments.
        </p>
      )}

      {draft && data && <Editor draft={draft} setDraft={setDraft} data={data} busy={busy} onSave={save} onCancel={() => { setDraft(null); setError(''); }} />}

      {data && data.announcements.length > 0 && (
        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-black">Announcements</h2>
          {data.announcements.map((a) => (
            <article key={a.id} className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusChip a={a} />
                    <span className="rounded-full bg-[#F1EADB] px-2.5 py-1 text-[11px] font-bold">{a.audienceName}</span>
                    {a.volunteer_form && <span className="rounded-full bg-[#1d372c] px-2.5 py-1 text-[11px] font-bold text-white">Volunteer sign-up</span>}
                    {a.rsvp_event_id && <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-900">Opens RSVP: {data.rsvpEvents?.find((e) => e.id === a.rsvp_event_id)?.name || 'event'}</span>}
                    {a.link_url && <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-900">Opens a link</span>}
                    {a.button_label && <span className="rounded-full bg-[#F1EADB] px-2.5 py-1 text-[11px] font-bold">Button: {a.button_label}</span>}
                    {a.must_answer && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">Must answer</span>}
                    <span className="rounded-full bg-[#F1EADB] px-2.5 py-1 text-[11px] font-bold">{['English', ...(a.translations?.lg ? ['Luganda'] : []), ...(a.translations?.sw ? ['Kiswahili'] : [])].join(' · ')}</span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold">{a.title}</h3>
                  <p className="text-sm text-gray-500">
                    {formatChurchTime(a.starts_at)} → {formatChurchTime(a.ended_at || a.ends_at)} · {a.platforms.map((p) => POPUP_PLATFORM_LABELS[p]?.split(' (')[0] || p).join(', ')}
                    {a.createdByName ? ` · by ${a.createdByName}` : ''}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    {a.volunteer_form ? `${a.counts.registered} volunteered · ` : ''}{a.counts.acknowledged} read · {a.counts.declined} said not this time
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setParams({ id: a.id })} className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-gray-200 px-3 text-sm font-bold"><Users size={15} /> Responses</button>
                  {!a.ended_at && Date.parse(a.ends_at) > Date.now() && (
                    <>
                      <button type="button" onClick={() => { setDraft(draftFrom(a)); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-gray-200 px-3 text-sm font-bold"><Pencil size={15} /> Edit</button>
                      <button type="button" disabled={busy} onClick={() => void end(a)} className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-200 px-3 text-sm font-bold text-red-700"><StopCircle size={15} /> End now</button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
      {data && data.canPublish && data.announcements.length === 0 && !draft && !data.setupNeeded && (
        <p className="mt-6 rounded-3xl border border-dashed border-gray-200 bg-white px-5 py-10 text-center text-sm text-gray-500">No pop-up announcements yet. Tap <b>New announcement</b> to send one.</p>
      )}

      {openId && data && <Responses id={openId} announcement={data.announcements.find((a) => a.id === openId) || null} onClose={() => setParams({})} />}
    </div>
  );
}

function StatusChip({ a }: { a: Announcement }) {
  const now = Date.now();
  const label = a.ended_at || Date.parse(a.ends_at) <= now ? 'Ended' : a.live ? 'Live now' : 'Scheduled';
  const tone = label === 'Live now' ? 'bg-emerald-100 text-emerald-800' : label === 'Scheduled' ? 'bg-sky-100 text-sky-800' : 'bg-gray-100 text-gray-600';
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${tone}`}>{label}</span>;
}

function Editor({ draft, setDraft, data, busy, onSave, onCancel }: {
  draft: Draft; setDraft: (d: Draft) => void; data: Manage; busy: boolean; onSave: () => void; onCancel: () => void;
}) {
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const isDept = draft.audience !== 'everyone';
  const input = 'mt-1 block min-h-[46px] w-full rounded-xl border border-gray-200 bg-white px-3 text-base font-normal';
  return (
    <section className="mt-6 rounded-3xl border border-[#E6DCC6] bg-[#FFFDF8] p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black">{draft.id ? 'Edit announcement' : 'New announcement'}</h2>
        <button type="button" onClick={onCancel} aria-label="Cancel" className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-500"><X size={20} /></button>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <label className="block text-sm font-bold">Title
            <input className={input} maxLength={120} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. URGENT: Volunteers needed!" />
          </label>
          <label className="block text-sm font-bold">Message
            <textarea className={`${input} min-h-[200px] py-2`} maxLength={4000} value={draft.body} onChange={(e) => set({ body: e.target.value })} placeholder="Write the announcement as it should appear." />
          </label>
          <label className="block text-sm font-bold">Signed by <span className="font-normal text-gray-500">(optional)</span>
            <input className={input} maxLength={120} value={draft.signature} onChange={(e) => set({ signature: e.target.value })} placeholder="e.g. PLCC Church Administration" />
          </label>
        </div>
        <div className="space-y-4">
          <label className="block text-sm font-bold">Who should see it
            <select className={input} value={draft.audience} onChange={(e) => set({ audience: e.target.value, platforms: e.target.value === 'everyone' ? draft.platforms : draft.platforms.filter((p) => p !== 'website') })}>
              {data.canChurchWide && <option value="everyone">The whole church (and website visitors)</option>}
              {data.departments.map((d) => <option key={d.id} value={d.id}>Members of {d.name}</option>)}
            </select>
          </label>
          <fieldset>
            <legend className="text-sm font-bold">Show it on</legend>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {POPUP_PLATFORMS.map((p) => {
                const disabled = p === 'website' && isDept;
                const on = draft.platforms.includes(p) && !disabled;
                return (
                  <label key={p} className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-sm ${disabled ? 'border-gray-100 text-gray-300' : 'border-gray-200'}`}>
                    <input type="checkbox" disabled={disabled} checked={on} onChange={(e) => set({ platforms: e.target.checked ? [...draft.platforms, p] : draft.platforms.filter((x) => x !== p) })} />
                    {POPUP_PLATFORM_LABELS[p]}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm font-bold">Starts
              <input type="date" className={input} value={draft.startDate} onChange={(e) => set({ startDate: e.target.value })} />
            </label>
            <label className="block text-sm font-bold">&nbsp;
              <input type="time" className={input} value={draft.startTime} onChange={(e) => set({ startTime: e.target.value })} />
            </label>
            <label className="block text-sm font-bold">Ends (switches off)
              <input type="date" className={input} value={draft.endDate} onChange={(e) => set({ endDate: e.target.value })} />
            </label>
            <label className="block text-sm font-bold">&nbsp;
              <input type="time" className={input} value={draft.endTime} onChange={(e) => set({ endTime: e.target.value })} />
            </label>
          </div>
          <p className="-mt-2 text-xs text-gray-500">Times are church time (Kampala).</p>
          <label className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-3">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={draft.mustAnswer} onChange={(e) => set({ mustAnswer: e.target.checked })} />
            <span><b className="block text-sm">People must answer</b><span className="text-sm text-gray-500">No close button: they tap “I’ve read this” (or register / not this time) before continuing.</span></span>
          </label>
          <MainButton draft={draft} set={set} data={data} input={input} />
        </div>
      </div>
      <Translations draft={draft} setDraft={setDraft} data={data} />
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={onSave} className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#1d372c] px-6 font-bold text-white disabled:opacity-50">
          {busy && <Loader2 size={16} className="animate-spin" />}{draft.id ? 'Save changes' : 'Publish'}
        </button>
        <button type="button" onClick={onCancel} className="min-h-[48px] rounded-2xl border border-gray-200 px-5 font-bold">Cancel</button>
      </div>
    </section>
  );
}

/** Main button: "I've read this", the volunteer form, an RSVP / sign-up page, or any link — and its words. */
function MainButton({ draft, set, data, input }: { draft: Draft; set: (p: Partial<Draft>) => void; data: Manage; input: string }) {
  const kinds: [ButtonKind, string][] = [
    ['read', '“I’ve read this”'],
    ['form', 'Volunteer form'],
    ...(data.canLinkRsvp !== false ? ([['rsvp', 'RSVP / Sign-up page']] as [ButtonKind, string][]) : []),
    ...(data.canChooseButton ? ([['link', 'Link']] as [ButtonKind, string][]) : []),
  ];
  const labels = draft.buttonKind === 'form' ? FORM_LABELS : draft.buttonKind === 'rsvp' ? RSVP_LABELS : LINK_BUTTON_LABELS;
  const pick = (kind: ButtonKind) =>
    set({ buttonKind: kind, buttonLabel: kind === 'read' ? '' : (kind === 'form' ? FORM_LABELS : kind === 'rsvp' ? RSVP_LABELS : LINK_BUTTON_LABELS).includes(draft.buttonLabel) ? draft.buttonLabel : DEFAULT_LABEL[kind] });
  return (
    <fieldset className="rounded-2xl border border-gray-200 bg-white p-3">
      <legend className="px-1 text-sm font-bold">Main button</legend>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Main button">
        {kinds.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={draft.buttonKind === k} onClick={() => pick(k)}
            className={`min-h-[42px] rounded-xl border px-2 text-sm font-bold ${draft.buttonKind === k ? 'border-[#1d372c] bg-[#1d372c] text-white' : 'border-gray-200 text-gray-700'}`}>
            {label}
          </button>
        ))}
      </div>
      {draft.buttonKind === 'read' && <p className="mt-2 text-xs text-gray-500">People tap “I’ve read this” to close it.</p>}
      {draft.buttonKind === 'form' && <p className="mt-2 text-xs text-gray-500">Opens a form here: name, phone, email, departments, availability. Sign-ups go to you and Church Administration and stop at the end time.</p>}
      {draft.buttonKind === 'rsvp' && (
        <label className="mt-2 block text-sm font-bold">Event
          <select className={input} value={draft.rsvpEventId} onChange={(e) => set({ rsvpEventId: e.target.value })}>
            <option value="">Choose an event…</option>
            {(data.rsvpEvents || []).map((ev) => <option key={ev.id} value={ev.id}>{ev.name} · {ev.date}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">The button opens the event’s RSVP / sign-up page; everyone signs up there (Events → Event RSVPs).</span>
        </label>
      )}
      {draft.buttonKind === 'link' && (
        <label className="mt-2 block text-sm font-bold">Link
          <input className={input} inputMode="url" placeholder="https://…" value={draft.linkUrl} onChange={(e) => set({ linkUrl: e.target.value })} />
        </label>
      )}
      {draft.buttonKind !== 'read' && (
        <div className="mt-3">
          <p className="text-sm font-bold">Button says</p>
          <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Button words">
            {labels.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={draft.buttonLabel === l} onClick={() => set({ buttonLabel: l })}
                className={`min-h-[38px] rounded-full border px-3 text-sm font-bold ${draft.buttonLabel === l ? 'border-[#1d372c] bg-[#1d372c] text-white' : 'border-gray-200 text-gray-700'}`}>
                {l}
              </button>
            ))}
          </div>
          {data.canChooseButton ? (
            <input className={input} maxLength={40} placeholder="Or type your own" value={labels.includes(draft.buttonLabel) ? '' : draft.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} />
          ) : (
            <p className="mt-1 text-xs text-amber-800">Choosing the words needs a one-time database update (popup_announcements.sql).</p>
          )}
          <p className="mt-1 text-xs text-gray-500">Ready-made words also show in Luganda and Kiswahili.</p>
        </div>
      )}
    </fieldset>
  );
}

/** Luganda and Kiswahili versions: members pick their language on the pop-up. */
function Translations({ draft, setDraft, data }: { draft: Draft; setDraft: (d: Draft) => void; data: Manage }) {
  const [busy, setBusy] = useState<'' | 'lg' | 'sw'>('');
  const [err, setErr] = useState('');
  const input = 'mt-1 block min-h-[46px] w-full rounded-xl border border-gray-200 bg-white px-3 text-base font-normal';
  if (!data.canTranslate) {
    return <p className="mt-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Luganda and Kiswahili versions need a one-time database update (supabase/migrations/popup_announcements.sql).</p>;
  }
  const setText = (lang: 'lg' | 'sw', patch: Partial<{ title: string; body: string; signature: string }>) =>
    setDraft({ ...draft, translations: { ...draft.translations, [lang]: { ...draft.translations[lang], ...patch } } });
  const auto = async (lang: 'lg' | 'sw') => {
    setBusy(lang);
    setErr('');
    try {
      const out = await call<{ ok: true; title: string; body: string; signature: string }>(API, {
        method: 'POST',
        body: JSON.stringify({ action: 'translate', target: lang, title: draft.title, body: draft.body, signature: draft.signature }),
      });
      setText(lang, { title: out.title, body: out.body, signature: out.signature });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  return (
    <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-4">
      <h3 className="font-black">Other languages <span className="text-sm font-normal text-gray-500">(optional)</span></h3>
      <p className="mt-1 text-sm text-gray-600">Members can switch the pop-up to Luganda or Kiswahili. Fill in a version below and it’s offered; leave it empty and they see the English.</p>
      {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {(['lg', 'sw'] as const).map((lang) => (
          <div key={lang} className="space-y-2 rounded-2xl bg-[#FBF7EE] p-3">
            <div className="flex items-center justify-between gap-2">
              <b>{lang === 'lg' ? 'Luganda' : 'Kiswahili'}</b>
              {data.canAutoTranslate && (
                <button type="button" disabled={Boolean(busy) || draft.title.length < 3 || draft.body.length < 10} onClick={() => void auto(lang)} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-xs font-bold disabled:opacity-40">
                  {busy === lang && <Loader2 size={13} className="animate-spin" />} Translate for me
                </button>
              )}
            </div>
            <label className="block text-sm font-bold">Title
              <input className={input} lang={lang} maxLength={120} value={draft.translations[lang].title} onChange={(e) => setText(lang, { title: e.target.value })} />
            </label>
            <label className="block text-sm font-bold">Message
              <textarea className={`${input} min-h-[140px] py-2`} lang={lang} maxLength={4000} value={draft.translations[lang].body} onChange={(e) => setText(lang, { body: e.target.value })} />
            </label>
            <label className="block text-sm font-bold">Signed by
              <input className={input} lang={lang} maxLength={120} value={draft.translations[lang].signature} onChange={(e) => setText(lang, { signature: e.target.value })} />
            </label>
          </div>
        ))}
      </div>
      {data.canAutoTranslate && <p className="mt-2 text-xs text-gray-500">Machine translation is a starting point. Please have a fluent speaker check it before publishing.</p>}
    </section>
  );
}

function Responses({ id, announcement, onClose }: { id: string; announcement: Announcement | null; onClose: () => void }) {
  const [rows, setRows] = useState<ResponseRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    call<{ ok: true; responses: ResponseRow[] }>(`${API}&action=responses&id=${encodeURIComponent(id)}`)
      .then((d) => alive && setRows(d.responses))
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, [id]);
  const signups = useMemo(() => (rows || []).filter((r) => r.answer === 'registered' && r.form), [rows]);
  const others = useMemo(() => (rows || []).filter((r) => r.answer !== 'registered'), [rows]);
  const download = () => {
    const head = ['Name', 'Phone', 'Email', 'Departments', 'Availability', 'Notes', 'From', 'Account', 'Sent (church time)'];
    const lines = signups.map((r) => [r.form!.name, r.form!.phone, r.form!.email, r.form!.departments.join('; '), r.form!.availability, r.form!.notes, r.source, r.accountName, formatChurchTime(r.created_at)].map(csvEscape).join(','));
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(announcement?.title || 'volunteers').replace(/[^\w]+/g, '-').slice(0, 40)}-signups.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="fixed inset-0 z-[500] flex items-end justify-center bg-black/40 lg:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Responses" className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-white p-5 lg:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-gray-400">Responses</p>
            <h2 className="text-lg font-black">{announcement?.title || 'Announcement'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-500"><X size={20} /></button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        {!rows && !error && <div className="flex justify-center py-10 text-gray-400"><Loader2 className="animate-spin" /></div>}
        {rows && announcement?.rsvp_event_id && (
          <p className="mt-3 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900">
            Sign-ups for this announcement are on the event’s RSVP page.{' '}
            <a className="font-bold underline" href={`#/events/cookout-rsvps?eventId=${encodeURIComponent(announcement.rsvp_event_id)}`}>Open Event RSVPs</a>
          </p>
        )}
        {rows && (
          <>
            {announcement?.volunteer_form && !announcement?.rsvp_event_id && (
              <div className="mt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">{signups.length} volunteer{signups.length === 1 ? '' : 's'}</h3>
                  {signups.length > 0 && <button type="button" onClick={download} className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-gray-200 px-3 text-sm font-bold"><Download size={15} /> Download spreadsheet</button>}
                </div>
                <ul className="mt-2 divide-y divide-gray-100">
                  {signups.map((r) => (
                    <li key={r.id} className="py-3 text-sm">
                      <p className="font-bold">{r.form!.name} <span className="font-normal text-gray-500">· {r.form!.phone}{r.form!.email ? ` · ${r.form!.email}` : ''}</span></p>
                      <p className="text-gray-700">{r.form!.departments.join(', ')}</p>
                      {r.form!.availability && <p className="text-gray-500">Available: {r.form!.availability}</p>}
                      {r.form!.notes && <p className="text-gray-500">{r.form!.notes}</p>}
                      <p className="text-xs text-gray-400">{formatChurchTime(r.created_at)} · {r.source || 'PLCC'}{r.accountName ? ` · account: ${r.accountName}` : ''}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-4">
              <h3 className="font-bold">{others.length} other answer{others.length === 1 ? '' : 's'} <span className="font-normal text-gray-500">(signed-in members)</span></h3>
              <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                {others.map((r) => (
                  <li key={r.id} className="text-gray-600">{r.accountName || 'Member'} — {r.answer === 'declined' ? 'not this time' : 'read it'}</li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
