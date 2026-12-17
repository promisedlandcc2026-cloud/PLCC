import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, BarChart3, Check, ChevronLeft, ChevronRight, Copy, Download, Eye, FileText, Image as ImageIcon, Info, Layers,
  Loader2, Mail, RotateCcw, Search, Send, ShieldCheck, Trash2, UserCheck, UserPlus, UserRound, Users, X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { authedFetch } from '../lib/authedFetch';
import { admissionsCsv } from '../lib/admissionsExport';
import {
  DAY_MS, DELETE_REASONS, MAX_BULK_DELETE, MAX_BULK_REMIND, RECOVERY_DAYS, STATUS_LABEL, duplicateVerdict, photoSatisfied, reminderText,
  type AdmissionPermissions, type AdmissionStatus, type DuplicateVerdict, type PhotoState,
} from '../lib/admissionRules';

/**
 * PLCC ONE Member Admissions Center (Dec 17 2026).
 * For Super Admins and anyone with the "Admit new members" right. Every rule shown here is enforced
 * again by api/_utils/admissionsHandler.ts and the database; this page only reflects the answers.
 */
type Duplicate = { id: string; name: string; contact: string; status: 'member' | 'waiting'; verified: boolean; reason: 'name' | 'email' | 'phone'; directory: string | null; signedUpAt: string | null };
type Person = {
  id: string; name: string; contact: string; canEmail: boolean; phone: string | null; signedUpAt: string | null; path: 'new' | 'current' | null;
  verification: ('email' | 'phone')[]; photo: PhotoState; duplicates: Duplicate[];
  status: AdmissionStatus; need: Exclude<AdmissionStatus, 'duplicate'>; remindedAt: string | null; canAdmit: boolean; canRemind: boolean;
};
type DeletedPerson = {
  id: string; name: string; contact: string; signedUpAt: string | null; deletedAt: string; deletedBy: string; reason: string; note: string | null; daysLeft: number;
};
type Tab = 'all' | AdmissionStatus | 'deleted';
type Dialog =
  | { kind: 'delete' | 'admit' | 'remind'; people: Person[] }
  | { kind: 'photo'; person: Person; action: 'replace_photo' | 'waive_photo' }
  | { kind: 'restore'; person: DeletedPerson };

const API = '/api/vault?resource=community&subResource=admissions';
const PAGE_SIZE = 25;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const day = (value: string | null) => (value && Number.isFinite(Date.parse(value)) ? dateFormat.format(Date.parse(value)) : '—');
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const digits = (value: string) => value.replace(/\D/g, '');

const STATUS_STYLE: Record<AdmissionStatus, string> = {
  verify: 'bg-[#fdecea] text-[#8e231c]',
  photo: 'bg-[#fdf1d3] text-[#6f4a05]',
  duplicate: 'bg-[#eceaf8] text-[#463a86]',
  ready: 'bg-[#e0f0e4] text-[#14532d]',
};
const TABS: { id: Exclude<Tab, 'deleted'>; label: string; Icon: typeof Mail }[] = [
  { id: 'all', label: 'All pending', Icon: Users },
  { id: 'verify', label: 'Awaiting verification', Icon: Mail },
  { id: 'photo', label: 'Awaiting profile photo', Icon: ImageIcon },
  { id: 'ready', label: 'Ready to admit', Icon: UserCheck },
  { id: 'duplicate', label: 'Possible duplicates', Icon: Layers },
];
const button = 'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50';
const outline = `${button} border border-[#b9c9bf] bg-white text-[#123f2b] hover:bg-[#f3f7f4]`;
const primary = `${button} bg-[#0f4a30] text-white hover:bg-[#0b3824]`;
const danger = `${button} bg-[#b3261e] text-white hover:bg-[#8e1d17]`;
const field = 'min-h-11 w-full rounded-lg border border-[#b9c9bf] bg-white px-3 text-sm text-[#16251f]';

const verifiedText = (p: Person) => p.verification.length
  ? p.verification.map((method) => (method === 'email' ? 'Email verified' : 'Phone verified')).join(' · ') : 'Not verified';
function photoText(p: Person) {
  if (p.photo.waived) return 'Exception granted';
  if (p.photo.url) return p.photo.reason ? 'New photo requested' : 'Submitted';
  return p.photo.required ? 'Missing' : 'Not required';
}
/** Why Admit is off, in plain words. */
const blockedBy = (p: Person) => p.status === 'duplicate' ? 'Review the possible duplicate first'
  : p.need === 'verify' ? 'Email or phone not verified yet' : p.need === 'photo' ? 'Profile photo still needed' : '';

const verdictOf = (p: Person): DuplicateVerdict => duplicateVerdict(p.verification.length > 0, p.duplicates);
/** The account the verdict is about: the Active one, else an admitted one, else the verified one. */
const keyMatch = (p: Person) => p.duplicates.find((d) => d.status === 'member' && d.directory === 'Active')
  || p.duplicates.find((d) => d.status === 'member') || p.duplicates.find((d) => d.verified) || p.duplicates[0];
const VERDICT: Record<DuplicateVerdict, { short: (p: Person) => string; advice: string; tone: string }> = {
  active: { short: (p) => `Active as ${keyMatch(p).contact}`, advice: 'This person already has an Active account, so this copy can be deleted.', tone: 'bg-[#e0f0e4] text-[#14532d]' },
  member: { short: (p) => `Admitted as ${keyMatch(p).contact}, not Active`, advice: 'The other account was admitted but is not Active in Canaan. Check it there before deleting this one.', tone: 'bg-[#fdf1d3] text-[#6f4a05]' },
  other_verified: { short: (p) => `${keyMatch(p).contact} is verified, this is not`, advice: 'Neither is Active. The other account is verified, so keep that one and delete this copy.', tone: 'bg-[#fdf1d3] text-[#6f4a05]' },
  this_verified: { short: () => 'This one is verified, the other is not', advice: 'Neither is Active. This account is verified, so keep this one and delete the other.', tone: 'bg-[#fdf1d3] text-[#6f4a05]' },
  both_verified: { short: () => 'Both verified, neither Active', advice: 'Neither is Active and both are verified. Ask which one they use and keep only that one.', tone: 'bg-[#fdf1d3] text-[#6f4a05]' },
  none: { short: () => 'Neither is Active or verified', advice: 'Neither account is Active or verified. Ask which email or phone they use, keep that one and delete the other.', tone: 'bg-[#fdecea] text-[#8e231c]' },
};
type DuplicateFilter = 'all' | 'active' | 'verified' | 'none' | 'member';
const DUPLICATE_FILTERS: { id: DuplicateFilter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'active', label: 'Active on another account' }, { id: 'verified', label: 'Not Active, one or both verified' },
  { id: 'none', label: 'Neither Active nor verified' }, { id: 'member', label: 'Admitted, not Active' },
];
const filterOf = (p: Person): DuplicateFilter => {
  const verdict = verdictOf(p);
  return verdict === 'active' || verdict === 'none' || verdict === 'member' ? verdict : 'verified';
};

function download(content: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Native dialog: focus stays inside, Escape closes it, and the page behind cannot be used. */
const Modal: React.FC<{ title: string; kicker?: string; onClose: () => void; busy?: boolean; wide?: boolean; children: React.ReactNode }> = ({ title, kicker = 'PLCC ONE · Member Admissions', onClose, busy, wide, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="admissions-dialog" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] ${wide ? 'max-w-2xl' : 'max-w-lg'} overflow-y-auto rounded-2xl border-0 bg-white p-0 text-[#16251f] shadow-2xl backdrop:bg-[#08291d]/60`}>
      <div className="flex items-start justify-between gap-4 border-b border-[#e3eae5] px-5 py-4 sm:px-6">
        <div>
          <h2 id="admissions-dialog" className="text-xl font-extrabold">{title}</h2>
          <p className="mt-0.5 text-xs font-semibold text-[#52645a]">{kicker}</p>
        </div>
        <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-[#f3f7f4]"><X size={20} aria-hidden /></button>
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </dialog>
  );
};

const StatusPill: React.FC<{ status: AdmissionStatus }> = ({ status }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
);
const Face: React.FC<{ person: Person; className?: string }> = ({ person, className = 'h-10 w-10' }) => person.photo.url
  ? <img src={person.photo.url} alt="" loading="lazy" className={`${className} shrink-0 rounded-full object-cover`} />
  : <span className={`${className} inline-flex shrink-0 items-center justify-center rounded-full bg-[#e4eee7] text-[#234d38]`}><UserRound size={20} aria-hidden /></span>;
const Fact: React.FC<{ ok: boolean; Icon: typeof Mail; text: string }> = ({ ok, Icon, text }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-semibold ${ok ? 'text-[#14532d]' : 'text-[#9b2c22]'}`}><Icon size={16} aria-hidden className="shrink-0" /> {text}</span>
);

const AdmitMembersPage: React.FC = () => {
  const navigate = useNavigate();
  const [people, setPeople] = useState<Person[]>([]);
  const [can, setCan] = useState<AdmissionPermissions>({ admit: true, delete: false, bulkDelete: false });
  const [setupNeeded, setSetupNeeded] = useState(false);
  /** Dec 17: false when the server can't send email (no Resend key). */
  const [emailReady, setEmailReady] = useState(true);
  const [copiedFor, setCopiedFor] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<DeletedPerson[] | null>(null);
  const [deletedCount, setDeletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [since, setSince] = useState('any');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(0);
  const [duplicateFilter, setDuplicateFilter] = useState<DuplicateFilter>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [viewId, setViewId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [confirmCount, setConfirmCount] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authedFetch(API);
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) { setDenied(true); return; }
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load new sign-ups.');
      const next: Person[] = Array.isArray(data.people) ? data.people : [];
      setPeople(next);
      setCan(data.can);
      setSetupNeeded(Boolean(data.setupNeeded));
      if (typeof data.emailReady === 'boolean') setEmailReady(data.emailReady);
      setDeletedCount(data.deletedCount || 0);
      const ids = new Set(next.map((p) => p.id));
      setSelected((prev) => new Set([...prev].filter((id) => ids.has(id))));
      setLoaded(true);
    } catch (e: any) {
      setError(e?.message || 'Could not load new sign-ups.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDeleted = useCallback(async () => {
    try {
      const res = await authedFetch(`${API}&view=deleted`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load deleted applicants.');
      setDeleted(data.people);
      setDeletedCount(data.people.length);
    } catch (e: any) {
      setDeleted([]);
      setError(e?.message || 'Could not load deleted applicants.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const chooseTab = (next: Tab) => {
    setTab(next);
    setDuplicateFilter('all');
    setPage(0);
    setSelected(new Set());
    setError(null);
    if (next === 'deleted') { setDeleted(null); void loadDeleted(); }
  };

  const post = async (body: Record<string, unknown>) => {
    const res = await authedFetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'That could not be saved. Please try again.');
    return data;
  };

  /** Run one change, then show the database's own answer rather than guessing it. */
  const act = async (work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await work());
      setSelected(new Set());
    } catch (e: any) {
      setError(e?.message || 'That could not be saved. Please try again.');
    } finally {
      setDialog(null);
      await load();
      if (tab === 'deleted') await loadDeleted();
      setBusy(false);
    }
  };

  const admit = (list: Person[]) => act(async () => {
    const done: string[] = [];
    const problems: string[] = [];
    for (const p of list) {
      try { await post({ action: 'admit', userId: p.id, photoUrl: p.photo.url || undefined }); done.push(p.name); }
      catch (e: any) { problems.push(`${p.name}: ${e?.message}`); }
    }
    if (done.length) setViewId(null);
    if (!done.length) throw new Error(problems.join(' '));
    return `Admitted ${done.length <= 3 ? done.join(', ') : plural(done.length, 'applicant')}.${problems.length ? ` Not admitted: ${problems.join(' ')}` : ''}`;
  });
  const remind = (list: Person[]) => act(async () => {
    const data = await post({ action: 'remind', userIds: list.map((p) => p.id) });
    return `Reminder emailed to ${data.sent.length === 1 ? list.find((p) => p.id === data.sent[0])?.name : plural(data.sent.length, 'applicant')}.${data.skipped ? ` ${plural(data.skipped, 'person', 'people')} skipped.` : ''}`;
  });
  const remove = (list: Person[]) => act(async () => {
    const data = await post({ action: 'delete', userIds: list.map((p) => p.id), reason, note, confirmCount: Number(confirmCount) });
    setViewId(null);
    return `Deleted ${list.length === 1 ? list[0].name : plural(data.deleted.length, 'applicant')}. You can restore ${list.length === 1 ? 'the application' : 'them'} from Recently Deleted for ${RECOVERY_DAYS} days.${data.failed.length ? ` ${plural(data.failed.length, 'application')} could not be deleted because ${data.failed.length === 1 ? 'it' : 'they'} changed.` : ''}`;
  });

  const open = (next: Dialog) => {
    const duplicate = next.kind === 'delete' && next.people.every((p) => p.status === 'duplicate');
    setReason(duplicate ? DELETE_REASONS[0] : '');
    setNote('');
    setConfirmCount('');
    setError(null);
    setDialog(next);
  };

  const counts = useMemo(() => {
    const c: Record<Exclude<Tab, 'deleted'>, number> = { all: people.length, verify: 0, photo: 0, ready: 0, duplicate: 0 };
    for (const p of people) c[p.status] += 1;
    return c;
  }, [people]);

  const matches = useCallback((p: { name: string; contact: string; phone?: string | null; signedUpAt: string | null }) => {
    const q = search.trim().toLowerCase();
    const number = digits(q).replace(/^0+/, '');
    // "0780…" finds a number saved as "+256 780…".
    const isNumber = number.length >= 3 && /^[\d\s()+-]+$/.test(q);
    const found = !q || q.split(/\s+/).every((word) => `${p.name} ${p.contact}`.toLowerCase().includes(word))
      || (isNumber && digits(`${p.phone || ''} ${/@/.test(p.contact) ? '' : p.contact}`).includes(number));
    return found && (since === 'any' || (p.signedUpAt !== null && Date.now() - Date.parse(p.signedUpAt) <= Number(since) * DAY_MS));
  }, [search, since]);

  const rows = useMemo(() => people
    .filter((p) => (tab === 'all' || p.status === tab) && (tab !== 'duplicate' || duplicateFilter === 'all' || filterOf(p) === duplicateFilter) && matches(p))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name)
      : (Date.parse(b.signedUpAt || '') - Date.parse(a.signedUpAt || '') || 0) * (sort === 'oldest' ? -1 : 1)), [people, tab, duplicateFilter, matches, sort]);
  const deletedRows = (deleted || []).filter(matches);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const chosen = rows.filter((p) => selected.has(p.id));
  const admittable = chosen.filter((p) => p.canAdmit);
  const remindable = chosen.filter((p) => p.canRemind && p.canEmail);
  const viewing = people.find((p) => p.id === viewId) || null;
  const allVisible = visible.length > 0 && visible.every((p) => selected.has(p.id));
  const canDelete = can.delete && !setupNeeded;
  const dates = people.map((p) => Date.parse(p.signedUpAt || '')).filter(Number.isFinite);
  const dateRange = (list: Person[]) => {
    const times = list.map((p) => Date.parse(p.signedUpAt || '')).filter(Number.isFinite);
    return times.length ? dateFormat.formatRange(Math.min(...times), Math.max(...times)) : '—';
  };

  const toggle = (ids: string[], on: boolean) => setSelected((prev) => {
    const next = new Set(prev);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });

  const exportTitle = tab === 'all' || tab === 'deleted' ? 'Pending Applicants' : tab === 'verify' ? 'Pending Contact Verification' : STATUS_LABEL[tab];
  const exportName = `plcc-${exportTitle.toLowerCase().replace(/\s+/g, '-')}`;
  const exportCsv = () => download(admissionsCsv([
    ['Member', 'Email or phone', 'Date signed up', 'Verification', 'Profile photo', 'Status', 'Other account'],
    ...rows.map((p) => [p.name, p.contact, p.signedUpAt || '', verifiedText(p), photoText(p), STATUS_LABEL[p.status], p.duplicates.length ? VERDICT[verdictOf(p)].short(p) : '']),
  ]), 'text/csv;charset=utf-8', `${exportName}.csv`);
  const exportPdf = async () => {
    setBusy(true);
    setError(null);
    try {
      const [{ createAdmissionsPdf }, response] = await Promise.all([import('../lib/admissionsPdf'), fetch('/images/awc-logo.png')]);
      if (!response.ok) throw new Error('logo');
      createAdmissionsPdf(exportTitle, rows.map((p) => ({
        name: p.name, contact: p.contact || '—', signupDate: day(p.signedUpAt), status: STATUS_LABEL[p.status],
      })), dateRange(rows), new Uint8Array(await response.arrayBuffer())).save(`${exportName}.pdf`);
    } catch {
      setError('Could not download the PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const whatsApp = (p: Person) => {
    const number = digits(p.phone || p.contact);
    if (p.canEmail || number.length < 9 || (p.status !== 'verify' && p.status !== 'photo')) return null;
    return `https://wa.me/${number}?text=${encodeURIComponent(reminderText(p.name, p.need as 'verify' | 'photo', p.photo.reason).text)}`;
  };

  const reminderButton = (p: Person, wide = false) => {
    if (p.status !== 'verify' && p.status !== 'photo') return null;
    const link = whatsApp(p);
    const style = wide ? outline : 'inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#b9c9bf] bg-white text-[#123f2b] hover:bg-[#f3f7f4] disabled:cursor-not-allowed disabled:opacity-40';
    if (link) return <a href={link} target="_blank" rel="noreferrer" className={style} aria-label={`Send a WhatsApp reminder to ${p.name}`} title="Send a WhatsApp reminder"><Send size={17} aria-hidden />{wide && 'WhatsApp reminder'}</a>;
    // Email isn't set up on the server: send it from your own phone or computer instead.
    if (p.canEmail && !emailReady) {
      const msg = reminderText(p.name, p.need as 'verify' | 'photo', p.photo.reason);
      const mail = `mailto:${encodeURIComponent(p.contact)}?subject=${encodeURIComponent(msg.subject)}&body=${encodeURIComponent(msg.text)}`;
      return <a href={mail} className={style} aria-label={`Email ${p.name} from your own email app`} title="Opens your email app with the message ready"><Mail size={17} aria-hidden />{wide && 'Email from my phone'}</a>;
    }
    const why = setupNeeded ? 'Needs the database update' : !p.canRemind ? `Reminded ${day(p.remindedAt)}. Try again after 24 hours.` : 'Send reminder';
    return <button type="button" disabled={busy || !p.canRemind || !p.canEmail} onClick={() => open({ kind: 'remind', people: [p] })} className={style}
      aria-label={`Send a reminder to ${p.name}`} title={why}><Send size={17} aria-hidden />{wide && 'Send reminder'}</button>;
  };

  const rowActions = (p: Person) => (
    <div className="flex items-center gap-2">
      {p.status === 'duplicate' && !p.canAdmit
        ? <button type="button" disabled={busy} onClick={() => setViewId(p.id)} className="inline-flex h-10 min-w-[5.5rem] items-center justify-center rounded-lg border border-[#8d82c9] px-3 text-sm font-bold text-[#463a86] hover:bg-[#f5f4fc]" aria-label={`Review possible duplicate for ${p.name}`}>Review</button>
        : <button type="button" disabled={busy || !p.canAdmit} title={p.canAdmit ? undefined : blockedBy(p)} onClick={() => open({ kind: 'admit', people: [p] })}
            aria-label={p.canAdmit ? `Admit ${p.name}` : `Admit ${p.name}. Not available: ${blockedBy(p)}`}
            className="inline-flex h-10 min-w-[5.5rem] items-center justify-center gap-1.5 rounded-lg bg-[#0f4a30] px-3 text-sm font-bold text-white hover:bg-[#0b3824] disabled:cursor-not-allowed disabled:bg-[#edf1ee] disabled:text-[#66766c]"><Check size={16} aria-hidden /> Admit</button>}
      <button type="button" onClick={() => setViewId(p.id)} aria-label={`View ${p.name}`} title="View application" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#b9c9bf] bg-white text-[#123f2b] hover:bg-[#f3f7f4]"><Eye size={17} aria-hidden /></button>
      {reminderButton(p)}
      {canDelete && <button type="button" disabled={busy} onClick={() => open({ kind: 'delete', people: [p] })} aria-label={`Delete ${p.name}`} title="Delete applicant" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e3aaa5] bg-white text-[#b3261e] hover:bg-[#fdf3f2]"><Trash2 size={17} aria-hidden /></button>}
    </div>
  );

  const duplicateNote = (p: Person) => p.status === 'duplicate' && (
    <p className={`mt-2 w-fit max-w-[17rem] rounded-lg px-2.5 py-1 text-xs font-bold [overflow-wrap:anywhere] ${VERDICT[verdictOf(p)].tone}`}>{VERDICT[verdictOf(p)].short(p)}</p>
  );

  const checkbox = (p: Person) => <input type="checkbox" className="h-5 w-5 accent-[#0f4a30]" aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onChange={(e) => toggle([p.id], e.target.checked)} />;

  const list = rows.length === 0 ? (
    <div className="px-5 py-14 text-center">
      <p className="font-bold">{search || since !== 'any' ? 'No applicants match your search.' : tab === 'ready' ? 'Nobody is ready to admit yet.' : 'Nobody is waiting here right now.'}</p>
      {tab === 'ready' && !search && <p className="mt-1 text-sm text-[#52645a]">Applicants appear here once their contact is verified and their photo is in.</p>}
      {(search || since !== 'any') && <button type="button" onClick={() => { setSearch(''); setSince('any'); }} className={`${outline} mt-4`}>Clear search and filters</button>}
    </div>
  ) : (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-left text-sm" aria-label={exportTitle}>
          <thead className="bg-[#0f4a30] text-white">
            <tr>
              <th scope="col" className="w-12 py-3 pl-5"><input type="checkbox" className="h-5 w-5 accent-[#dfad42]" aria-label="Select everyone on this page" checked={allVisible} onChange={(e) => toggle(visible.map((p) => p.id), e.target.checked)} /></th>
              {['Member', 'Signed up', 'Verification', 'Profile photo', 'Status', 'Actions'].map((label) => <th key={label} scope="col" className="whitespace-nowrap px-3 py-3 font-bold">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.id} className={`border-t border-[#e3eae5] ${selected.has(p.id) ? 'bg-[#f1f7f3]' : 'hover:bg-[#fafcfa]'}`}>
                <td className="py-3 pl-5">{checkbox(p)}</td>
                <th scope="row" className="px-3 py-3 font-normal">
                  <div className="flex items-center gap-3"><Face person={p} />
                    <div className="min-w-0"><span className="block font-bold">{p.name}</span><span className="block text-xs text-[#52645a] [overflow-wrap:anywhere]">{p.contact || '—'}</span></div></div>
                </th>
                <td className="whitespace-nowrap px-3 py-3">{day(p.signedUpAt)}</td>
                <td className="px-3 py-3"><Fact ok={p.verification.length > 0} Icon={p.verification.length ? Check : Mail} text={p.verification.length ? 'Verified' : 'Not verified'} /></td>
                <td className="px-3 py-3"><Fact ok={photoSatisfied(p.photo)} Icon={ImageIcon} text={photoText(p)} /></td>
                <td className="px-3 py-3"><StatusPill status={p.status} />{duplicateNote(p)}</td>
                <td className="px-3 py-3 pr-5">{rowActions(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-[#e3eae5] lg:hidden">
        {visible.map((p) => (
          <li key={p.id} className={`p-4 ${selected.has(p.id) ? 'bg-[#f1f7f3]' : ''}`}>
            <div className="flex items-start gap-3">
              <label className="-m-2 p-2">{checkbox(p)}</label><Face person={p} />
              <div className="min-w-0 flex-1"><p className="font-bold">{p.name}</p><p className="text-xs text-[#52645a] [overflow-wrap:anywhere]">{p.contact || '—'}</p></div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <StatusPill status={p.status} />
              <Fact ok={p.verification.length > 0} Icon={p.verification.length ? Check : Mail} text={p.verification.length ? 'Verified' : 'Not verified'} />
              <Fact ok={photoSatisfied(p.photo)} Icon={ImageIcon} text={`Photo: ${photoText(p).toLowerCase()}`} />
              <span className="text-[#52645a]">{day(p.signedUpAt)}</span>
            </div>
            {duplicateNote(p)}
            <div className="mt-3">{rowActions(p)}</div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3eae5] px-5 py-3 text-sm text-[#52645a]">
        <p role="status">Showing {current * PAGE_SIZE + 1}–{current * PAGE_SIZE + visible.length} of {rows.length}</p>
        {pageCount > 1 && <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)} className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#b9c9bf] disabled:opacity-40"><ChevronLeft size={18} aria-hidden /></button>
          <span>Page {current + 1} of {pageCount}</span>
          <button type="button" aria-label="Next page" disabled={current >= pageCount - 1} onClick={() => setPage(current + 1)} className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#b9c9bf] disabled:opacity-40"><ChevronRight size={18} aria-hidden /></button>
        </div>}
      </div>
    </>
  );

  const deletedList = deleted === null ? (
    <p role="status" className="flex items-center gap-2 p-6 text-sm"><Loader2 size={16} className="animate-spin" aria-hidden /> Loading deleted applicants…</p>
  ) : (
    <>
      <p className="border-b border-[#e3eae5] bg-[#fbfaf5] px-5 py-3 text-sm text-[#52645a]">Applications stay here for {RECOVERY_DAYS} days and are then permanently removed. Restoring puts the applicant back exactly where they were.</p>
      {deletedRows.length === 0 ? <p className="px-5 py-14 text-center font-bold">{deleted.length ? 'No deleted applicants match your search.' : 'No applicants have been deleted in the last 30 days.'}</p> : (
        <ul className="divide-y divide-[#e3eae5]">
          {deletedRows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 text-sm">
              <div className="min-w-[14rem] flex-1"><p className="font-bold">{p.name}</p><p className="text-xs text-[#52645a] [overflow-wrap:anywhere]">{p.contact || '—'}</p></div>
              <div className="min-w-[14rem] flex-1"><p className="font-semibold">{p.reason}{p.note ? `: ${p.note}` : ''}</p><p className="text-xs text-[#52645a]">Deleted {day(p.deletedAt)} by {p.deletedBy}</p></div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${p.daysLeft <= 5 ? 'bg-[#fdecea] text-[#8e231c]' : 'bg-[#fdf1d3] text-[#6f4a05]'}`}>{plural(p.daysLeft, 'day')} left</span>
              <button type="button" disabled={busy} onClick={() => open({ kind: 'restore', person: p })} aria-label={`Restore ${p.name}`} className={outline}><RotateCcw size={16} aria-hidden /> Restore</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  const footer = (confirm: React.ReactNode) => (
    <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <button type="button" className={outline} disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
      {confirm}
    </div>
  );
  const spinner = busy && <Loader2 size={16} className="animate-spin" aria-hidden />;

  return (
    <div className="min-h-screen bg-white text-[#112d20]">
      <header className="overflow-hidden rounded-b-[50%_1.5rem] border-b-[5px] border-[#dfad42] bg-[#08291d] bg-cover bg-[center_45%] text-white"
        style={{ backgroundImage: 'linear-gradient(90deg, #08291d 22%, #08291de0 48%, #08291d20 100%), url(/canaan-sunrise-road.png)' }}>
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <img src="/images/awc-logo.png" alt="" className="h-12 w-12 rounded-full border border-white/60 sm:h-14 sm:w-14" />
            <span className="font-serif text-3xl font-bold">PLCC</span>
            <span className="hidden border-l border-white/60 pl-3 text-xs font-bold uppercase leading-tight min-[430px]:block sm:text-sm">Promised Land<br />Christian Center</span>
          </div>
          <button type="button" onClick={() => navigate('/')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#dfad42] bg-[#08291d]/85 px-4 text-sm font-bold"><ArrowLeft size={16} aria-hidden /> PLCC ONE</button>
        </div>
      </header>

      <main className={`mx-auto max-w-[1480px] px-4 pt-6 sm:px-8 ${chosen.length ? 'pb-48 sm:pb-32' : 'pb-12'}`}>
        <div className="flex items-start gap-4">
          <div className="hidden rounded-2xl bg-[#e8f1ea] p-3.5 text-[#0f4a30] sm:block"><UserPlus aria-hidden size={30} /></div>
          <div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Member Admissions Center</h1>
            <p className="mt-1.5 text-sm text-[#52645a] sm:text-base">Review new PLCC ONE sign-ups, help them finish, and admit those who are ready.</p>
          </div>
        </div>

        {denied ? <p className="mt-8 rounded-xl bg-[#f3f7f4] p-5 text-sm">This page is for the Admissions team. Ask a Super Admin for the “Admit new members” right.</p>
        : !loaded ? (loading
            ? <p role="status" className="mt-8 flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" aria-hidden /> Loading new sign-ups…</p>
            : <div className="mt-8"><p role="alert" className="text-sm font-bold text-[#b3261e]">{error}</p><button type="button" onClick={() => { setError(null); void load(); }} className={`${outline} mt-4`}>Retry</button></div>)
        : <>
          <nav aria-label="Applicant status" className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => chooseTab(id)}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left first:col-span-2 md:first:col-span-1 ${tab === id ? 'border-[#0f4a30] bg-[#0f4a30] text-white' : 'border-[#dde6e0] bg-white hover:border-[#8fae9c]'}`}>
                <Icon size={22} aria-hidden className={`shrink-0 ${tab === id ? 'text-[#f1c869]' : 'text-[#8a6414]'}`} />
                <span><span className="block text-2xl font-black leading-tight tabular-nums">{counts[id].toLocaleString()}</span><span className="block text-xs font-semibold leading-tight">{label}</span></span>
              </button>
            ))}
          </nav>

          <div className="mt-5 grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_17.5rem]">
            <section aria-label="Applicants" className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[15rem] flex-1">
                  <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#52645a]" />
                  <input type="search" aria-label="Search by name, email or phone" placeholder="Search by name, email or phone" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className={`${field} !pl-10`} />
                </div>
                <select aria-label="Registration date" value={since} onChange={(e) => { setSince(e.target.value); setPage(0); }} className={`${field} !w-auto flex-1 sm:flex-none`}>
                  <option value="any">Signed up: any time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
                </select>
                {tab !== 'deleted' && <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)} className={`${field} !w-auto flex-1 sm:flex-none`}>
                  <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option>
                </select>}
                {tab !== 'deleted' && <div className="flex w-full gap-3 sm:w-auto">
                  <button type="button" onClick={() => void exportPdf()} disabled={busy || !rows.length} className={`${outline} flex-1`}><FileText size={17} aria-hidden /> PDF</button>
                  <button type="button" onClick={exportCsv} disabled={!rows.length} className={`${outline} flex-1`}><Download size={17} aria-hidden /> CSV</button>
                </div>}
                {canDelete && <button type="button" aria-pressed={tab === 'deleted'} onClick={() => chooseTab(tab === 'deleted' ? 'all' : 'deleted')} className={tab === 'deleted' ? primary : outline}><Trash2 size={17} aria-hidden /> Recently deleted ({deletedCount})</button>}
              </div>

              {setupNeeded && can.delete && <p className="mt-4 flex gap-2 rounded-xl border border-[#ecd9a4] bg-[#fdf8ea] px-4 py-3 text-sm text-[#5f4209]"><Info size={18} aria-hidden className="mt-0.5 shrink-0" /> Delete, Recently Deleted, duplicate review and reminders switch on once the Admissions Center database update has been run.</p>}
              {notice && <p role="status" className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-[#b7dcc2] bg-[#eef8f1] px-4 py-2 text-sm font-bold text-[#14532d]"><span className="py-2">{notice}</span><button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="inline-flex h-10 w-10 shrink-0 items-center justify-center"><X size={16} aria-hidden /></button></p>}
              {error && <p role="alert" className="mt-4 rounded-xl border border-[#efc1bd] bg-[#fdf3f2] px-4 py-3 text-sm font-bold text-[#8e231c]">{error}</p>}

              {tab === 'duplicate' && counts.duplicate > 0 && (
                <div role="group" aria-label="Other account" className="mt-4 flex flex-wrap gap-2">
                  {DUPLICATE_FILTERS.map(({ id, label }) => {
                    const n = id === 'all' ? counts.duplicate : people.filter((p) => p.status === 'duplicate' && filterOf(p) === id).length;
                    if (id !== 'all' && !n) return null;
                    return <button key={id} type="button" aria-pressed={duplicateFilter === id} onClick={() => { setDuplicateFilter(id); setPage(0); setSelected(new Set()); }}
                      className={`min-h-11 rounded-full border px-4 text-sm font-bold ${duplicateFilter === id ? 'border-[#0f4a30] bg-[#0f4a30] text-white' : 'border-[#b9c9bf] bg-white text-[#123f2b] hover:bg-[#f3f7f4]'}`}>{label} ({n})</button>;
                  })}
                </div>
              )}
              <div className="mt-4 overflow-hidden rounded-xl border border-[#dde6e0] bg-white" data-testid="admit-list" aria-busy={loading}>{tab === 'deleted' ? deletedList : list}</div>
            </section>

            <aside className="grid gap-4 md:grid-cols-2 2xl:grid-cols-1">
              <section className="rounded-xl border border-[#dde6e0] p-5" aria-labelledby="account-summary">
                <h2 id="account-summary" className="flex items-center gap-2 font-extrabold"><BarChart3 size={19} aria-hidden className="text-[#8a6414]" /> Account summary</h2>
                <dl className="mt-3 divide-y divide-[#e3eae5] text-sm">
                  {[['Email or phone not verified', people.filter((p) => !p.verification.length).length], ['Verified, photo needed', people.filter((p) => p.need === 'photo').length], ['Requirements complete', people.filter((p) => p.need === 'ready').length]].map(([label, n]) => (
                    <div key={label} className="flex items-center justify-between gap-3 py-2"><dt>{label}</dt><dd className="text-lg font-black tabular-nums">{n}</dd></div>
                  ))}
                  <div className="py-2"><dt>Sign-up dates</dt><dd className="font-semibold">{dates.length ? dateRange(people) : '—'}</dd></div>
                </dl>
                <p className="mt-1 text-xs text-[#52645a]">Includes possible duplicates, so these can be higher than the cards above.</p>
              </section>
              <section className="rounded-xl bg-[#fbf6e8] p-5 text-sm" aria-labelledby="admission-rules">
                <h2 id="admission-rules" className="flex items-center gap-2 font-extrabold"><ShieldCheck size={19} aria-hidden className="text-[#8a6414]" /> Before you admit</h2>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#3f4f46]">
                  <li>Their email or phone must be verified.</li><li>They need a clear profile photo, or an authorized exception.</li><li>Possible duplicates must be reviewed first.</li>
                </ul>
                <p className="mt-3 text-[#3f4f46]">Admitting gives the Member role only. A Super Admin assigns staff roles.</p>
              </section>
            </aside>
          </div>
        </>}
      </main>

      {chosen.length > 0 && tab !== 'deleted' && (
        <div role="region" aria-label="Selected applicants" className="fixed inset-x-0 bottom-0 z-30 border-t border-[#dde6e0] bg-white px-4 py-3 shadow-[0_-6px_20px_rgb(8_41_29/0.12)] sm:px-8">
          <div className="mx-auto flex max-w-[1480px] flex-wrap items-center gap-2 sm:gap-3">
            <p className="mr-auto font-extrabold">{chosen.length} selected</p>
            <button type="button" className="min-h-11 px-3 text-sm font-bold underline" onClick={() => setSelected(new Set())}>Clear</button>
            <button type="button" disabled={busy || !admittable.length} onClick={() => open({ kind: 'admit', people: admittable })} className={primary}><Check size={17} aria-hidden /> Admit ({admittable.length})</button>
            {emailReady && <button type="button" disabled={busy || !remindable.length} onClick={() => open({ kind: 'remind', people: remindable.slice(0, MAX_BULK_REMIND) })} className={outline}><Send size={17} aria-hidden /> Remind ({remindable.length})</button>}
            {canDelete && (can.bulkDelete || chosen.length === 1) && <button type="button" disabled={busy || chosen.length > MAX_BULK_DELETE} title={chosen.length > MAX_BULK_DELETE ? `Up to ${MAX_BULK_DELETE} at a time` : undefined}
              onClick={() => open({ kind: 'delete', people: chosen })} className={`${outline} !border-[#e3aaa5] !text-[#b3261e]`}><Trash2 size={17} aria-hidden /> Delete ({chosen.length})</button>}
          </div>
        </div>
      )}

      {viewing && !dialog && (
        <Modal wide title={viewing.name} onClose={() => setViewId(null)} busy={busy}>
          <div className="flex flex-col gap-5 sm:flex-row">
            {viewing.photo.url
              ? <a href={viewing.photo.url} target="_blank" rel="noreferrer" aria-label="Open the full photo" className="shrink-0"><img src={viewing.photo.url} alt={`Profile photo submitted by ${viewing.name}`} className="h-52 w-52 rounded-xl object-cover" /></a>
              : <Face person={viewing} className="h-24 w-24" />}
            <dl className="grid flex-1 content-start gap-3 text-sm">
              <div><dt className="text-xs font-bold text-[#52645a]">Email or phone</dt><dd className="font-semibold [overflow-wrap:anywhere]">{viewing.contact || '—'}</dd></div>
              <div><dt className="text-xs font-bold text-[#52645a]">Signed up</dt><dd>{day(viewing.signedUpAt)}{viewing.path && ` · ${viewing.path === 'new' ? 'New guest' : 'Current member'}`}</dd></div>
              <div><dt className="text-xs font-bold text-[#52645a]">Verification</dt><dd><Fact ok={viewing.verification.length > 0} Icon={viewing.verification.length ? Check : Mail} text={verifiedText(viewing)} /></dd></div>
              <div><dt className="text-xs font-bold text-[#52645a]">Profile photo</dt><dd><Fact ok={photoSatisfied(viewing.photo)} Icon={ImageIcon} text={photoText(viewing)} />{viewing.photo.reason && <span className="block whitespace-pre-line text-[#52645a]">Asked for a new photo: {viewing.photo.reason}</span>}</dd></div>
              <div><dt className="sr-only">Status</dt><dd><StatusPill status={viewing.status} /></dd></div>
              {viewing.remindedAt && <div><dt className="text-xs font-bold text-[#52645a]">Last reminder</dt><dd>{day(viewing.remindedAt)}</dd></div>}
            </dl>
          </div>
          {viewing.duplicates.length > 0 && (
            <section className="mt-5 rounded-xl border border-[#d5d0ee] bg-[#f7f6fd] p-4 text-sm" aria-labelledby="duplicate-review">
              <h3 id="duplicate-review" className="flex items-center gap-2 font-extrabold text-[#463a86]"><Layers size={18} aria-hidden /> Accounts that look like the same person</h3>
              <p data-testid="duplicate-verdict" className={`mt-3 rounded-lg px-3 py-2 font-bold ${VERDICT[verdictOf(viewing)].tone}`}>{VERDICT[verdictOf(viewing)].advice}</p>
              <ul className="mt-3 divide-y divide-[#d5d0ee]">
                {[{ ...viewing, self: true, directory: 'Visitor' as string | null, verified: viewing.verification.length > 0, reason: null, waiting: true },
                  ...viewing.duplicates.map((d) => ({ ...d, self: false, waiting: d.status === 'waiting' }))].map((d) => {
                  const copy = !d.self && canDelete ? people.find((p) => p.id === d.id) : undefined;
                  return (
                    <li key={d.id} data-testid={d.self ? undefined : 'possible-duplicate'} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0"><p className="font-bold [overflow-wrap:anywhere]">{d.contact || '—'}</p>
                        <p className="text-xs text-[#52645a]">{d.self ? 'This account' : `${d.name} · same ${d.reason}`} · signed up {day(d.signedUpAt)}</p></div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-3 py-1 text-xs font-bold ${d.directory === 'Active' ? 'bg-[#14532d] text-white' : 'bg-[#e8ebe9] text-[#3f4f46]'}`}>{d.directory === 'Active' ? 'Active' : d.waiting ? 'Not active' : d.directory ? `Admitted · ${d.directory}` : 'Admitted · status unknown'}</span>
                        {d.waiting && <span className={`rounded-full px-3 py-1 text-xs font-bold ${d.verified ? 'bg-[#e0f0e4] text-[#14532d]' : 'bg-[#fdecea] text-[#8e231c]'}`}>{d.verified ? 'Verified' : 'Not verified'}</span>}
                        {copy && <button type="button" disabled={busy} onClick={() => open({ kind: 'delete', people: [copy] })} aria-label={`Delete the copy with ${d.contact}`} className="min-h-11 px-2 text-sm font-bold text-[#b3261e] underline">Delete this copy</button>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {viewing.duplicates.every((d) => d.reason === 'name') && <p className="text-[#3f4f46]">Only the name matches, so make sure it is the same person.</p>}
              {!setupNeeded && <><p className="mt-3 text-[#3f4f46]">If this account is a different person or the one to keep, confirm it here.</p>
                <button type="button" disabled={busy} className={`${outline} mt-3`} onClick={() => void act(async () => {
                  await post({ action: 'clear_duplicates', userId: viewing.id, reviewedIds: viewing.duplicates.map((d) => d.id) });
                  return `Duplicate review saved for ${viewing.name}.`;
                })}>{spinner}Keep this application</button></>}
            </section>
          )}
          {viewing.photo.required && !viewing.photo.waived && (
            <section className="mt-5 border-t border-[#e3eae5] pt-4"><h3 className="text-sm font-extrabold">Photo options</h3>
              <div className="mt-2 flex flex-wrap gap-3">
                {viewing.photo.url && !viewing.photo.reason && <button type="button" disabled={busy} className={outline} onClick={() => open({ kind: 'photo', person: viewing, action: 'replace_photo' })}>Request a new photo</button>}
                <button type="button" disabled={busy} className={outline} onClick={() => open({ kind: 'photo', person: viewing, action: 'waive_photo' })}>Grant photo exception</button>
              </div></section>
          )}
          {(viewing.status === 'verify' || viewing.status === 'photo') && (
            <section className="mt-5 border-t border-[#e3eae5] pt-4">
              <h3 className="text-sm font-extrabold">Let them know</h3>
              <p className="mt-1 text-sm text-[#3f4f46]">
                {viewing.status === 'photo' && viewing.photo.reason
                  ? 'They will see your note on the photo step as soon as they sign in to PLCC ONE.'
                  : 'They will see what is still needed as soon as they sign in to PLCC ONE.'}
                {!emailReady && ' Email from the server is not set up yet, so send the message yourself:'}
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                {!emailReady && viewing.canEmail && reminderButton(viewing, true)}
                <button type="button" className={outline} onClick={() => {
                  const msg = reminderText(viewing.name, viewing.need as 'verify' | 'photo', viewing.photo.reason);
                  void navigator.clipboard?.writeText(`${msg.subject}\n\n${msg.text}`).then(() => setCopiedFor(viewing.id), () => setCopiedFor(null));
                }}><Copy size={17} aria-hidden /> {copiedFor === viewing.id ? 'Copied' : 'Copy message'}</button>
              </div>
            </section>
          )}
          {error && <p role="alert" className="mt-4 text-sm font-bold text-[#b3261e]">{error}</p>}
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[#e3eae5] pt-4">
            {!viewing.canAdmit && <p className="mr-auto text-sm font-semibold text-[#52645a]">{blockedBy(viewing)}</p>}
            {canDelete && <button type="button" disabled={busy} onClick={() => open({ kind: 'delete', people: [viewing] })} className={`${outline} !border-[#e3aaa5] !text-[#b3261e]`}><Trash2 size={17} aria-hidden /> Delete</button>}
            {(emailReady || !viewing.canEmail) && reminderButton(viewing, true)}
            <button type="button" disabled={busy || !viewing.canAdmit} onClick={() => open({ kind: 'admit', people: [viewing] })} className={primary}><Check size={17} aria-hidden /> Admit</button>
          </div>
        </Modal>
      )}

      {dialog?.kind === 'delete' && (() => {
        const one = dialog.people.length === 1 ? dialog.people[0] : null;
        // Deleting every copy of someone who is not already admitted would leave them with no account at all.
        const going = new Set(dialog.people.map((p) => p.id));
        const lost = dialog.people.filter((p) => p.duplicates.length > 0 && p.duplicates.every((d) => d.status === 'waiting' && going.has(d.id)));
        const ready = reason && (reason !== 'Other' || note.trim().length >= 3) && (one || Number(confirmCount) === dialog.people.length);
        return (
          <Modal title={one ? 'Delete pending applicant?' : `Delete ${dialog.people.length} pending applicants?`} onClose={() => setDialog(null)} busy={busy}>
            <form onSubmit={(e) => { e.preventDefault(); if (ready) void remove(dialog.people); }}>
              {one ? <div className="flex items-center gap-3 rounded-xl bg-[#f6f8f6] p-3"><Face person={one} /><div className="min-w-0"><p className="font-bold">{one.name}</p><p className="text-xs text-[#52645a] [overflow-wrap:anywhere]">{one.contact}</p></div></div>
                : <ul className="max-h-40 list-disc overflow-y-auto rounded-xl bg-[#f6f8f6] py-3 pl-8 pr-3 text-sm">{dialog.people.map((p) => <li key={p.id}>{p.name}{p.need === 'ready' ? ' (requirements complete)' : ''}</li>)}</ul>}
              <p className="mt-4 text-sm leading-relaxed">
                {one ? (one.need === 'ready' ? 'This applicant has completed the requirements and could be admitted. ' : 'This applicant has not completed the onboarding process. ') : ''}
                Deleting {one ? 'this account will remove their pending application and prevent them' : 'these accounts will remove their pending applications and prevent them'} from continuing their current registration.
              </p>
              <p className="mt-2 text-sm leading-relaxed">An administrator can restore {one ? 'it' : 'them'} from Recently Deleted for {RECOVERY_DAYS} days. After that, {one ? 'it is' : 'they are'} permanently removed.</p>
              {one && one.duplicates.length > 0 && <p className={`mt-3 rounded-lg px-3 py-2 text-sm font-bold [overflow-wrap:anywhere] ${VERDICT[verdictOf(one)].tone}`}>{VERDICT[verdictOf(one)].short(one)}</p>}
              {lost.length > 0 && <p role="alert" className="mt-3 rounded-lg bg-[#fdecea] px-3 py-2 text-sm font-bold text-[#8e231c]">You selected every copy for some people, so they would have no account left: {[...new Set(lost.map((p) => p.name))].join(', ')}.</p>}
              <label className="mt-4 block text-sm font-bold">Reason for deletion
                <select required value={reason} onChange={(e) => setReason(e.target.value)} className={`${field} mt-1 font-normal`}><option value="" disabled>Choose a reason</option>{DELETE_REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
              <label className="mt-3 block text-sm font-bold">{reason === 'Other' ? 'Explain the reason' : 'Note (optional)'}
                <textarea rows={2} maxLength={300} required={reason === 'Other'} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1 py-2 font-normal`} /></label>
              {!one && <label className="mt-3 block text-sm font-bold">Type {dialog.people.length} to confirm
                <input inputMode="numeric" autoComplete="off" value={confirmCount} onChange={(e) => setConfirmCount(e.target.value)} className={`${field} mt-1 font-normal`} /></label>}
              <p className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#52645a]"><ShieldCheck size={16} aria-hidden /> This action requires administrative authorization and is recorded.</p>
              {footer(<button type="submit" disabled={busy || !ready} className={danger}>{spinner || <Trash2 size={17} aria-hidden />} {one ? 'Delete applicant' : `Delete ${dialog.people.length} applicants`}</button>)}
            </form>
          </Modal>
        );
      })()}

      {dialog?.kind === 'admit' && (
        <Modal title={dialog.people.length === 1 ? `Admit ${dialog.people[0].name}?` : `Admit ${dialog.people.length} applicants?`} onClose={() => setDialog(null)} busy={busy}>
          <ul className="max-h-72 space-y-2 overflow-y-auto">{dialog.people.map((p) => <li key={p.id} className="flex items-center gap-3"><Face person={p} className="h-14 w-14" /><div className="min-w-0"><p className="font-bold">{p.name}</p><p className="text-xs text-[#52645a] [overflow-wrap:anywhere]">{p.contact} · {verifiedText(p)} · Photo: {photoText(p).toLowerCase()}</p></div></li>)}</ul>
          <p className="mt-4 text-sm">Check that each photo shows the person clearly. Admitting gives them the Member role in PLCC ONE.</p>
          {footer(<button type="button" disabled={busy} onClick={() => void admit(dialog.people)} className={primary}>{spinner || <Check size={17} aria-hidden />} Admit</button>)}
        </Modal>
      )}

      {dialog?.kind === 'remind' && (() => {
        const example = reminderText(dialog.people[0].name, dialog.people[0].need as 'verify' | 'photo', dialog.people[0].photo.reason);
        return (
          <Modal title={dialog.people.length === 1 ? `Remind ${dialog.people[0].name}?` : `Email ${dialog.people.length} applicants?`} onClose={() => setDialog(null)} busy={busy}>
            <p className="text-sm">{dialog.people.length === 1 ? `This email goes to ${dialog.people[0].contact}.` : 'Each person gets their own email about the step they still need. Here is the first one.'}</p>
            <div className="mt-3 max-h-72 overflow-y-auto whitespace-pre-line rounded-xl bg-[#f6f8f6] p-4 text-sm [overflow-wrap:anywhere]"><strong>{example.subject}</strong>{`\n\n${example.text}`}</div>
            {footer(<button type="button" disabled={busy} onClick={() => void remind(dialog.people)} className={primary}>{spinner || <Send size={17} aria-hidden />} Send {dialog.people.length === 1 ? 'reminder' : `${dialog.people.length} reminders`}</button>)}
          </Modal>
        );
      })()}

      {dialog?.kind === 'photo' && (
        <Modal title={dialog.action === 'replace_photo' ? 'Request a new photo' : 'Grant a photo exception'} onClose={() => setDialog(null)} busy={busy}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const { person, action } = dialog;
            void act(async () => {
              await post({ action, userId: person.id, reason, photoUrl: person.photo.url });
              return action === 'replace_photo' ? `${person.name} has been asked for a new photo.` : `Photo exception granted for ${person.name}.`;
            });
          }}>
            <p className="text-sm">{dialog.action === 'replace_photo' ? `${dialog.person.name} will see this reason and can upload another photo.` : `${dialog.person.name} can be admitted without a photo once their contact is verified.`}</p>
            <label className="mt-4 block text-sm font-bold">{dialog.action === 'replace_photo' ? 'Reason shown to the applicant' : 'Reason for the exception'}
              <textarea required minLength={3} maxLength={1500} rows={8} value={reason} onChange={(e) => setReason(e.target.value)} className={`${field} mt-1 py-2 font-normal`} /><span className="mt-1 block text-right text-xs font-normal text-[#52645a]">{reason.length.toLocaleString()} / 1,500</span></label>
            {footer(<button type="submit" disabled={busy || reason.trim().length < 3} className={primary}>{spinner} Save decision</button>)}
          </form>
        </Modal>
      )}

      {dialog?.kind === 'restore' && (
        <Modal title={`Restore ${dialog.person.name}?`} onClose={() => setDialog(null)} busy={busy}>
          <p className="text-sm leading-relaxed">Their application returns to the pending list and they can sign in and continue their registration. They still need to meet every requirement before they can be admitted.</p>
          {footer(<button type="button" disabled={busy} onClick={() => void act(async () => {
            await post({ action: 'restore', userId: dialog.person.id });
            return `Restored ${dialog.person.name}.`;
          })} className={primary}>{spinner || <RotateCcw size={17} aria-hidden />} Restore applicant</button>)}
        </Modal>
      )}
    </div>
  );
};

export default AdmitMembersPage;
