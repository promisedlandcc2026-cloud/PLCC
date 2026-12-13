import React, { useEffect, useRef, useState } from 'react';
import { Banknote, CalendarDays, Check, CircleDollarSign, FileText, Loader2, Lock, Paperclip, Plus, RotateCcw, Trash2, X, XCircle } from 'lucide-react';
import { departmentsApi, fmtUgx, kampalaParts, type DepartmentDetail, type ReqReceipt, type ReqStatus, type Requisition } from '../../lib/departments';
import { Notice } from './Activities';
import { EmptyState, NoteCard, PrimaryAction, RelatedLink, SectionHeading, StatTile, StepsCard, TabLayout, useDeptNav, useFocusTarget } from './TabKit';

/** Requisitions (Phase 3, Nov 25 2026): Head → Finance → Pastor → Paid. UGX. Every step recorded. */

export const REQ_STATUS: Record<ReqStatus, { label: string; cls: string }> = {
  PENDING_HEAD: { label: 'With the Head', cls: 'bg-amber-50 text-amber-700' },
  PENDING_FINANCE: { label: 'With Finance', cls: 'bg-amber-50 text-amber-700' },
  PENDING_PASTOR: { label: 'With a Pastor', cls: 'bg-amber-50 text-amber-700' },
  APPROVED: { label: 'Approved · awaiting payment', cls: 'bg-sky-50 text-sky-700' },
  PAID: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700' },
  REJECTED: { label: 'Sent back', cls: 'bg-red-50 text-red-700' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-500' },
};

type Save = (b: Record<string, unknown>, done?: string) => Promise<void>;

/** Head → Finance → Pastor → Paid tracker. */
export function ReqTracker({ r }: { r: Requisition }) {
  const headSkipped = !r.headAt && r.status !== 'PENDING_HEAD' && !(r.status === 'REJECTED' && r.rejectedStage === 'HEAD');
  const steps = [
    { key: 'HEAD', label: 'Head', who: r.headByName || (headSkipped ? 'Skipped' : ''), done: Boolean(r.headAt) || headSkipped },
    { key: 'FINANCE', label: 'Finance', who: r.financeByName, done: Boolean(r.financeAt) },
    { key: 'PASTOR', label: 'Pastor', who: r.pastorByName, done: Boolean(r.pastorAt) },
    { key: 'PAID', label: 'Paid', who: r.paidByName, done: Boolean(r.paidAt) },
  ];
  const current = r.status === 'PENDING_HEAD' ? 0 : r.status === 'PENDING_FINANCE' ? 1 : r.status === 'PENDING_PASTOR' ? 2 : r.status === 'APPROVED' ? 3 : -1;
  const rejectedAt = r.status === 'REJECTED' ? ['HEAD', 'FINANCE', 'PASTOR'].indexOf(r.rejectedStage || '') : -1;
  return (
    <ol className="mt-3 grid grid-cols-4 gap-1" aria-label="Approval steps">
      {steps.map((s, i) => {
        const state = rejectedAt === i ? 'rejected' : s.done ? 'done' : current === i ? 'current' : 'todo';
        const dot = state === 'done' ? 'bg-emerald-600 text-white' : state === 'current' ? 'bg-amber-400 text-white' : state === 'rejected' ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-400';
        return (
          <li key={s.key} className="flex flex-col items-center text-center">
            <span className={`h-7 w-7 rounded-full flex items-center justify-center text-[11px] font-black ${dot}`}>{state === 'done' ? <Check size={14} /> : state === 'rejected' ? <X size={14} /> : i + 1}</span>
            <span className="mt-1 text-[11px] font-bold text-gray-600">{s.label}</span>
            <span className="text-[10px] text-gray-400 truncate max-w-full">{s.who || ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function Requisitions({ data, onSave, onReload }: { data: DepartmentDetail; onSave: Save; onReload?: () => Promise<void> }) {
  const { can, department: d } = data;
  const [form, setForm] = useState<{ open: boolean; edit?: Requisition; activityId?: string }>({ open: false });
  // Dec 4: "Request money" tapped on an activity opens the form filled in for that activity.
  const nav = useDeptNav();
  useEffect(() => {
    if (nav?.intent?.kind !== 'request-money') return;
    setForm({ open: true, activityId: nav.intent.activityId });
    nav.clearIntent();
  }, [nav]);
  if (!data.phase3Ready) return <Notice text="Requisitions need a one-time setup. Ask your developer to run plcc_departments_phase3.sql in Supabase." />;
  const list = data.requisitions || [];
  const open = list.filter((r) => ['PENDING_HEAD', 'PENDING_FINANCE', 'PENDING_PASTOR', 'APPROVED', 'REJECTED'].includes(r.status));
  const done = list.filter((r) => r.status === 'PAID' || r.status === 'CANCELLED');
  const sum = (xs: Requisition[]) => xs.reduce((t, r) => t + r.amountUgx, 0);
  const yearStart = `${kampalaParts(new Date().toISOString()).date.slice(0, 4)}-01-01`;
  const paidThisYear = list.filter((r) => r.status === 'PAID' && (r.paidAt || '') >= yearStart);

  const canCreate = Boolean(can['requisitions.create'] && d.isActive);
  const newButton = canCreate ? <PrimaryAction color={d.color} icon={<Plus size={16} aria-hidden />} label="New requisition" onClick={() => setForm({ open: true })} /> : undefined;
  const inProgress = open.filter((r) => r.status !== 'REJECTED');
  const sentBack = open.filter((r) => r.status === 'REJECTED');

  return (
    <TabLayout
      color={d.color}
      icon={<CircleDollarSign size={22} />}
      title="Requisitions"
      subtitle="Money requests in UGX. Each goes Head → Finance → Pastor, then Finance pays."
      action={newButton}
      stats={
        <>
          <StatTile label="In progress" value={fmtUgx(sum(inProgress))} hint={`${inProgress.length} request${inProgress.length === 1 ? '' : 's'}`} />
          <StatTile label="Paid this year" value={fmtUgx(sum(paidThisYear))} color={d.color} hint={`${paidThisYear.length} paid`} />
          <StatTile label="Sent back" value={sentBack.length} highlight={sentBack.length > 0} />
          <StatTile label="All time" value={list.length} hint={`${done.length} closed`} />
        </>
      }
      aside={
        <>
          <StepsCard
            title="How requisitions work"
            color={d.color}
            steps={['A leader raises the request with the amount in UGX.', 'The Head approves it.', 'Finance checks it.', 'A Pastor gives final approval.', 'Finance pays and records the payment.']}
          />
          <NoteCard icon={<Lock size={14} />}>Only the Head, Treasurer, Finance, the Pastors and the Apostle can see this tab. Every step is recorded.</NoteCard>
        </>
      }
    >
      {list.length ? (
        <div className="space-y-6">
          {open.length ? (
            <section>
              <SectionHeading title="Open" count={open.length} tone={sentBack.length ? 'warn' : undefined} />
              <ul className="mt-3 space-y-3">{open.map((r) => <ReqCard key={r.id} r={r} data={data} onSave={onSave} onEdit={() => setForm({ open: true, edit: r })} />)}</ul>
            </section>
          ) : null}
          {done.length ? (
            <section>
              <SectionHeading title="Paid & cancelled" count={done.length} />
              <ul className="mt-3 space-y-3">{done.map((r) => <ReqCard key={r.id} r={r} data={data} onSave={onSave} onEdit={() => {}} />)}</ul>
            </section>
          ) : null}
        </div>
      ) : (
        <EmptyState
          color={d.color}
          icon={<CircleDollarSign size={28} />}
          title="No requisitions yet"
          text={can['requisitions.create'] ? 'Raise one when the department needs funds.' : 'Requisitions from this department will show here.'}
          action={newButton}
        />
      )}
      {form.open ? <ReqForm color={d.color} data={data} edit={form.edit} presetActivityId={form.activityId} onClose={() => setForm({ open: false })} onSave={onSave} onReload={onReload} /> : null}
    </TabLayout>
  );
}

export function ReqCard({ r, data, onSave, onEdit, departmentId, actor }: {
  r: Requisition;
  data?: DepartmentDetail;
  onSave: Save;
  onEdit?: () => void;
  departmentId?: string;
  actor?: { oversight: boolean; finance: boolean; head: boolean; meId?: string };
}) {
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'' | 'reject' | 'pay'>('');
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const meId = data?.me_id || actor?.meId;
  const isHead = data ? data.myRole === 'HEAD' : Boolean(actor?.head);
  const isFinance = data ? Boolean(data.me.isFinanceOfficer) : Boolean(actor?.finance);
  const isOversight = data ? data.me.isOversight : Boolean(actor?.oversight);
  const mine = r.createdBy === meId;
  const priorActor = r.headBy === meId || r.financeBy === meId;
  const canDecide = !mine && !priorActor && ((r.status === 'PENDING_HEAD' && isHead) || (r.status === 'PENDING_FINANCE' && isFinance) || (r.status === 'PENDING_PASTOR' && isOversight));
  const canPay = r.status === 'APPROVED' && isFinance && !mine;
  const canCancel = ['PENDING_HEAD', 'PENDING_FINANCE', 'PENDING_PASTOR', 'REJECTED'].includes(r.status) && (mine || isOversight || isHead || Boolean(data?.me.isFullRights));
  const canResubmit = r.status === 'REJECTED' && mine && data?.can['requisitions.create'];
  const color = r.department?.color || data?.department.color || '#0f3d2c';

  const run = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setErr('');
    try { await onSave({ requisitionId: r.id, ...(departmentId ? { id: departmentId } : {}), ...body }, done); setMode(''); setText(''); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  // Dec 4: highlight when linked to from an activity, and link back to the activity.
  const nav = useDeptNav();
  const { ref, ring } = useFocusTarget(r.id);
  const activity = data && r.activityId ? (data.activities || []).find((a) => a.id === r.activityId) : undefined;

  return (
    <li ref={ref} className={`rounded-2xl border border-gray-100 bg-white p-4 shadow-[0_1px_2px_rgba(13,26,20,0.04)] ${ring}`}>
      <div className="flex items-start gap-3">
        <span className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center" style={{ background: `${color}14`, color }}><Banknote size={20} aria-hidden /></span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-black text-[#0d1a14]">{r.title}</p>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${REQ_STATUS[r.status].cls}`}>{REQ_STATUS[r.status].label}</span>
          </div>
          <p className="text-lg font-black mt-0.5" style={{ color }}>{fmtUgx(r.amountUgx)}</p>
          <p className="text-[11px] text-gray-400">Raised by {r.createdByName} · {new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{r.neededBy ? ` · needed by ${new Date(`${r.neededBy}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}` : ''}</p>
          {r.purpose ? <p className="mt-2 text-sm text-gray-600 whitespace-pre-line">{r.purpose}</p> : null}
          {activity && nav?.visible.has('activities') ? (
            <div className="mt-2">
              <RelatedLink color={color} icon={<CalendarDays size={13} />} label={`For: ${activity.title}`} onClick={() => nav.open('activities', { kind: 'focus', id: activity.id })} />
            </div>
          ) : null}
        </div>
      </div>
      {r.status !== 'CANCELLED' ? <ReqTracker r={r} /> : null}
      {r.financeNote ? <p className="mt-3 rounded-xl bg-[#f7f6f2] px-3 py-2 text-xs text-gray-600"><b>Finance:</b> {r.financeNote}</p> : null}
      {r.status === 'REJECTED' && r.rejectNote ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800"><b>{r.rejectedByName}:</b> {r.rejectNote}</p> : null}
      {r.status === 'PAID' ? <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Paid by {r.paidByName} · ref <b>{r.paidReference}</b></p> : null}
      <ReceiptsRow r={r} color={color} mayAttach={Boolean(data && (r.createdBy === data.me_id || data.me.isFinanceOfficer || data.me.isOversight || data.me.isFullRights || data.can['finance.view']))} run={run} busy={busy} />
      {err ? <p className="mt-3 text-sm text-red-600">{err}</p> : null}

      {mode ? (
        <div className="mt-3">
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={mode === 'pay' ? 120 : 500} placeholder={mode === 'pay' ? 'Payment reference (e.g. Mobile Money ID)' : 'Why is it being sent back?'} className="w-full min-h-[48px] rounded-xl border border-gray-200 px-3 text-base" />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => { setMode(''); setText(''); }} className="min-h-[44px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">Cancel</button>
            {mode === 'pay'
              ? <button type="button" disabled={busy || text.trim().length < 2} onClick={() => void run({ action: 'req_paid', reference: text }, 'Payment recorded')} className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-40">Record payment</button>
              : <button type="button" disabled={busy || text.trim().length < 3} onClick={() => void run({ action: 'req_decide', decision: 'REJECT', note: text }, 'Sent back')} className="min-h-[44px] px-4 rounded-xl bg-red-600 text-sm font-bold text-white disabled:opacity-40">Send back</button>}
          </div>
        </div>
      ) : (canDecide || canPay || canCancel || canResubmit) ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-50 pt-3">
          {canDecide ? (
            <>
              <button type="button" disabled={busy} onClick={() => void run({ action: 'req_decide', decision: 'APPROVE' }, 'Approved')} className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-sm font-bold text-white flex items-center gap-1.5 disabled:opacity-50"><Check size={16} aria-hidden /> {r.status === 'PENDING_PASTOR' ? 'Give final approval' : r.status === 'PENDING_FINANCE' ? 'Budget checked · approve' : 'Approve'}</button>
              <button type="button" disabled={busy} onClick={() => setMode('reject')} className="min-h-[44px] px-4 rounded-xl bg-red-50 text-sm font-bold text-red-700 flex items-center gap-1.5"><RotateCcw size={15} aria-hidden /> Send back</button>
            </>
          ) : null}
          {canPay ? <button type="button" disabled={busy} onClick={() => setMode('pay')} className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-sm font-bold text-white flex items-center gap-1.5"><Banknote size={16} aria-hidden /> Mark as paid</button> : null}
          {canResubmit && onEdit ? <button type="button" onClick={onEdit} className="min-h-[44px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">Fix & resubmit</button> : null}
          {canCancel ? <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Cancel “${r.title}”?`)) void run({ action: 'req_cancel' }, 'Cancelled'); }} className="min-h-[44px] px-3 rounded-xl text-sm font-bold text-gray-500 flex items-center gap-1.5"><XCircle size={15} aria-hidden /> Cancel</button> : null}
        </div>
      ) : null}
    </li>
  );
}

/** Shrink a photo on the phone before upload (mobile data); PDFs go as they are. */
export async function readReceipt(file: File): Promise<{ mime: string; fileName: string; dataBase64: string }> {
  const toB64 = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]+,/, ''));
      fr.onerror = () => reject(new Error('The file could not be read.'));
      fr.readAsDataURL(blob);
    });
  if (file.type === 'application/pdf') {
    if (file.size > 3 * 1024 * 1024) throw new Error('That PDF is too large. Keep receipts under 3 MB.');
    return { mime: 'application/pdf', fileName: file.name, dataBase64: await toB64(file) };
  }
  if (!file.type.startsWith('image/')) throw new Error('Upload a photo or a PDF.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('This phone cannot open that photo type. Take a screenshot of it and upload that instead.'));
      i.src = url;
    });
    const scale = Math.min(1, 1800 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('The photo could not be prepared.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('The photo could not be prepared.');
    return { mime: 'image/jpeg', fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg', dataBase64: await toB64(blob) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const REQ_MAX_RECEIPTS = 5;
type Picked = { key: string; mime: string; fileName: string; dataBase64: string };

const receiptSub = (x: ReqReceipt) =>
  `Added by ${x.uploadedByName || 'someone'}${x.uploadedAt ? ` · ${new Date(x.uploadedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}`;

/** One receipt line — View, and remove when allowed. */
function ReceiptLine({ name, sub, url, color, onRemove, busy }: { name: string; sub: string; url?: string | null; color: string; onRemove?: () => void; busy?: boolean }) {
  return (
    <li className="flex items-center gap-2 rounded-xl bg-white px-2 py-1.5">
      <span className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center" style={{ background: `${color}14`, color }} aria-hidden><FileText size={15} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-[#0d1a14] truncate">{name}</span>
        <span className="block text-[11px] text-gray-500 truncate">{sub}</span>
      </span>
      {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center hover:bg-gray-50" style={{ color }}>View</a> : null}
      {onRemove ? <button type="button" disabled={busy} onClick={onRemove} className="h-9 w-9 shrink-0 rounded-lg text-gray-400 hover:bg-gray-50 hover:text-red-600 flex items-center justify-center disabled:opacity-40" aria-label={`Remove ${name}`}><Trash2 size={15} /></button> : null}
    </li>
  );
}

/** Dec 13 2026: receipts / quotes on a requisition — up to 5, from the moment it is raised. */
function ReceiptsRow({ r, color, mayAttach, run, busy }: { r: Requisition; color: string; mayAttach: boolean; run: (body: Record<string, unknown>, done: string) => Promise<void>; busy: boolean }) {
  const input = useRef<HTMLInputElement | null>(null);
  const [working, setWorking] = useState(false);
  const [localErr, setLocalErr] = useState('');
  const files = r.receipts || (r.receipt ? [r.receipt] : []);
  const manage = mayAttach && r.status !== 'CANCELLED';
  const room = REQ_MAX_RECEIPTS - files.length;
  if (!files.length && !manage) return null;

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []).slice(0, Math.max(0, room));
    e.target.value = '';
    if (!list.length) return;
    setWorking(true);
    setLocalErr('');
    try {
      for (let i = 0; i < list.length; i += 1) {
        const payload = await readReceipt(list[i]);
        await run({ action: 'req_receipt', ...payload }, list.length > 1 ? `${i + 1} of ${list.length} receipts added` : 'Receipt added');
      }
    } catch (x) {
      setLocalErr((x as Error).message);
    } finally {
      setWorking(false);
    }
  };
  const remove = (x: ReqReceipt) => {
    if (!window.confirm(`Remove ${x.name}?`)) return;
    void run({ action: 'req_receipt_remove', ...(x.id ? { attachmentId: x.id } : {}) }, 'Receipt removed');
  };

  return (
    <div className="mt-3 rounded-2xl border border-dashed p-3" style={{ borderColor: `${color}40`, background: `${color}08` }}>
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-gray-500"><Paperclip size={13} aria-hidden /> Receipts {files.length ? `(${files.length})` : ''}</p>
      {files.length ? (
        <ul className="space-y-1.5">
          {files.map((x, i) => <ReceiptLine key={x.id || i} name={x.name} sub={receiptSub(x)} url={x.url} color={color} busy={busy || working} onRemove={manage ? () => remove(x) : undefined} />)}
        </ul>
      ) : null}
      {manage && room > 0 ? (
        <>
          <input ref={input} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => void pick(e)} />
          <button type="button" disabled={busy || working} onClick={() => input.current?.click()} className="mt-1 w-full min-h-[40px] flex items-center justify-center gap-2 text-sm font-bold disabled:opacity-50" style={{ color }}>
            {working ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Paperclip size={16} aria-hidden />}
            {working ? 'Uploading receipt…' : files.length ? 'Add another receipt' : 'Add receipt (photo or PDF)'}
          </button>
        </>
      ) : null}
      {localErr ? <p className="mt-2 text-xs text-red-600">{localErr}</p> : null}
    </div>
  );
}

function ReqForm({ color, data, edit, presetActivityId, onClose, onSave, onReload }: { color: string; data: DepartmentDetail; edit?: Requisition; presetActivityId?: string; onClose: () => void; onSave: Save; onReload?: () => Promise<void> }) {
  const preset = !edit && presetActivityId ? (data.activities || []).find((a) => a.id === presetActivityId) : undefined;
  const [title, setTitle] = useState(edit?.title || (preset ? preset.title : ''));
  const [amount, setAmount] = useState(edit ? edit.amountUgx.toLocaleString('en-US') : preset?.budgetUgx ? preset.budgetUgx.toLocaleString('en-US') : '');
  const [purpose, setPurpose] = useState(edit?.purpose || '');
  const [neededBy, setNeededBy] = useState(edit?.neededBy || (preset ? kampalaParts(preset.startsAt).date : ''));
  const [activityId, setActivityId] = useState(edit?.activityId || preset?.id || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  // Dec 13 2026: receipts / quotes picked here upload right after the requisition is saved.
  const [picked, setPicked] = useState<Picked[]>([]);
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const already = edit ? (edit.receipts || (edit.receipt ? [edit.receipt] : [])).length : 0;
  const room = REQ_MAX_RECEIPTS - already - picked.length;
  const pickFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []).slice(0, Math.max(0, room));
    e.target.value = '';
    if (!list.length) return;
    setReading(true);
    setErr('');
    try {
      const out: Picked[] = [];
      for (const f of list) out.push({ key: `${Date.now()}-${Math.random()}`, ...(await readReceipt(f)) });
      setPicked((p) => [...p, ...out]);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setReading(false);
    }
  };
  const firstActs = (data.activities || []).filter((a) => a.status === 'APPROVED' || a.status === 'PENDING').slice(0, 15);
  // The activity this request was started from is always in the list.
  const acts = preset && !firstActs.some((a) => a.id === preset.id) ? [preset, ...firstActs] : firstActs;
  const today = kampalaParts(new Date().toISOString()).date;
  const fmt = (v: string) => { const n = v.replace(/\D/g, ''); return n ? Number(n).toLocaleString('en-US') : ''; };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const body = { action: edit ? 'req_resubmit' : 'req_create', requisitionId: edit?.id, title, amountUgx: amount, purpose, neededBy: neededBy || null, activityId: activityId || null };
    try {
      if (!picked.length) {
        await onSave(body, edit ? 'Resubmitted' : 'Requisition raised');
        onClose();
        return;
      }
      // Save the requisition first (to get its id), then upload each receipt to it.
      setStatus('Saving requisition…');
      const res = await departmentsApi.post({ id: data.department.id, ...body });
      const requisitionId = res.id || edit?.id;
      let failed = 0;
      for (let i = 0; i < picked.length; i += 1) {
        setStatus(`Uploading receipt ${i + 1} of ${picked.length}…`);
        try {
          const { key: _k, ...payload } = picked[i];
          await departmentsApi.post({ id: data.department.id, action: 'req_receipt', requisitionId, ...payload });
        } catch {
          failed += 1;
        }
      }
      if (onReload) await onReload();
      if (failed) {
        setErr(`Requisition saved, but ${failed} receipt${failed === 1 ? '' : 's'} could not be uploaded. Open it and add ${failed === 1 ? 'it' : 'them'} again.`);
        setPicked([]);
        setStatus('');
        setBusy(false);
        return;
      }
      onClose();
    } catch (e2) {
      setErr((e2 as Error).message);
      setStatus('');
      setBusy(false);
    }
  };
  const input = 'mt-1 w-full min-h-[48px] rounded-xl border border-gray-200 px-3 text-base font-normal bg-white';
  return (
    <div className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-black/40" onClick={() => !busy && onClose()}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-lg max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="sticky -top-6 z-10 -mx-6 -mt-6 mb-1 flex items-center justify-between bg-white px-6 pt-6 pb-3 border-b border-gray-50">
          <h2 className="text-xl font-black text-[#0d1a14]">{edit ? 'Fix & resubmit' : 'New requisition'}</h2>
          <button type="button" onClick={onClose} className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center" aria-label="Close"><X size={18} /></button>
        </div>
        {edit?.rejectNote ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800"><b>Sent back:</b> {edit.rejectNote}</p> : null}
        <label className="block mt-4 text-sm font-bold text-gray-700">What is it for?
          <input required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Two wireless microphones" className={input} />
        </label>
        <label className="block mt-3 text-sm font-bold text-gray-700">Amount (UGX)
          <input required inputMode="numeric" value={amount} onChange={(e) => setAmount(fmt(e.target.value))} placeholder="e.g. 1,200,000" className={`${input} text-lg font-black`} />
        </label>
        <label className="block mt-3 text-sm font-bold text-gray-700">Purpose & breakdown <span className="font-normal text-gray-400">(optional)</span>
          <textarea maxLength={2000} rows={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Why it is needed, and how the amount adds up" className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-base font-normal" />
        </label>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm font-bold text-gray-700">Needed by <span className="font-normal text-gray-400">(opt.)</span>
            <input type="date" min={today} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className={input} />
          </label>
          {acts.length && !edit ? (
            <label className="block text-sm font-bold text-gray-700">For an activity <span className="font-normal text-gray-400">(opt.)</span>
              <select value={activityId} onChange={(e) => setActivityId(e.target.value)} className={input}>
                <option value="">None</option>
                {acts.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
              </select>
            </label>
          ) : null}
        </div>
        <div className="mt-4 rounded-2xl border border-dashed p-3" style={{ borderColor: `${color}40`, background: `${color}08` }}>
          <p className="text-sm font-bold text-gray-700">Receipts & quotes <span className="font-normal text-gray-400">(optional)</span></p>
          <p className="text-xs text-gray-500">Photos or PDFs — a quote, invoice or receipt. Up to {REQ_MAX_RECEIPTS}, 3 MB each.</p>
          {picked.length ? (
            <ul className="mt-2 space-y-1.5">
              {picked.map((p) => <ReceiptLine key={p.key} name={p.fileName} sub="Will upload when you send" color={color} busy={busy} onRemove={() => setPicked((x) => x.filter((y) => y.key !== p.key))} />)}
            </ul>
          ) : null}
          <input ref={fileInput} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => void pickFiles(e)} />
          {room > 0 ? (
            <button type="button" disabled={busy || reading} onClick={() => fileInput.current?.click()} className="mt-2 w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold disabled:opacity-50" style={{ color }}>
              {reading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Paperclip size={16} aria-hidden />}
              {reading ? 'Preparing…' : picked.length ? 'Add another receipt' : 'Add receipt (photo or PDF)'}
            </button>
          ) : <p className="mt-2 text-center text-xs text-gray-400">That is the most a requisition can have.</p>}
        </div>
        {err ? <p className="mt-3 text-sm text-red-600">{err}</p> : null}
        <button type="submit" disabled={busy || reading} className="mt-5 w-full min-h-[48px] rounded-xl text-white font-bold disabled:opacity-50" style={{ background: color }}>{busy ? status || 'Sending…' : edit ? 'Resubmit' : 'Send for approval'}</button>
        <p className="mt-2 text-center text-xs text-gray-400">{data.myRole === 'HEAD' ? 'Goes to Finance, then a Pastor.' : 'Goes to the Head, then Finance, then a Pastor.'}</p>
      </form>
    </div>
  );
}
