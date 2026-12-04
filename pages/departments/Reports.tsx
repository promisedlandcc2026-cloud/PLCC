import React, { useRef, useState } from 'react';
import { BarChart3, CalendarCheck, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, FilePlus2, FileText, Gauge, Info, Loader2, Paperclip, RotateCcw, Trash2, Wallet, X } from 'lucide-react';
import { departmentsApi, fmtUgx, kampalaParts, pct, type DepartmentDetail, type Performance, type Report, type ReportAttachment, type ReportType } from '../../lib/departments';
import { readReceipt } from './Requisitions';
import { Notice } from './Activities';
import { EmptyState, NoteCard, PrimaryAction, StatTile, StepsCard, TabLayout, useDeptNav } from './TabKit';

/** Department reports & performance (Phase 3, Nov 25 2026). Reviewed by Pastors and the Apostle. */

const STATUS: Record<Report['status'], { label: string; cls: string }> = {
  SUBMITTED: { label: 'Awaiting review', cls: 'bg-amber-50 text-amber-700' },
  REVIEWED: { label: 'Reviewed', cls: 'bg-emerald-50 text-emerald-700' },
  RETURNED: { label: 'Returned', cls: 'bg-red-50 text-red-700' },
};
const SECTIONS: { key: keyof Pick<Report, 'summary' | 'achievements' | 'challenges' | 'plans' | 'supportNeeded'>; label: string; hint: string }[] = [
  { key: 'summary', label: 'Summary', hint: 'How the period went, in a few sentences' },
  { key: 'achievements', label: 'What went well', hint: 'Achievements, souls reached, milestones' },
  { key: 'challenges', label: 'Challenges', hint: 'What made things hard' },
  { key: 'plans', label: 'Plans for next period', hint: 'What you will do next' },
  { key: 'supportNeeded', label: 'Support needed from leadership', hint: 'People, money, decisions' },
];

type Save = (b: Record<string, unknown>, done?: string) => Promise<void>;
type Picked = { key: string; mime: string; fileName: string; dataBase64: string };
const MAX_FILES = 5;

/** Dec 4 2026: one receipt / attachment line — View, and remove when allowed. */
function FileLine({ name, sub, url, color, onRemove, busy }: { name: string; sub: string; url?: string | null; color: string; onRemove?: () => void; busy?: boolean }) {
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

const addedSub = (a: ReportAttachment) => `Added by ${a.uploadedByName}${a.uploadedAt ? ` · ${new Date(a.uploadedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}`;

/** Receipts on a submitted report: everyone who can see the report can view them; the writer (until reviewed) and Pastors can add or remove. */
export function ReportFiles({ r, color, canManage, onSave }: { r: Report; color: string; canManage: boolean; onSave?: Save }) {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const files = r.attachments || [];
  const manage = canManage && Boolean(onSave);
  if (!files.length && !manage) return null;
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []).slice(0, MAX_FILES - files.length);
    e.target.value = '';
    if (!list.length || !onSave) return;
    setBusy(true);
    setErr('');
    try {
      for (let i = 0; i < list.length; i += 1) {
        const payload = await readReceipt(list[i]);
        await onSave({ action: 'report_attach', reportId: r.id, ...payload }, list.length > 1 ? `${i + 1} of ${list.length} receipts added` : 'Receipt added');
      }
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (a: ReportAttachment) => {
    if (!onSave || !window.confirm(`Remove ${a.name}?`)) return;
    setBusy(true);
    setErr('');
    try { await onSave({ action: 'report_attach_remove', reportId: r.id, attachmentId: a.id }, 'Receipt removed'); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="mt-4 rounded-2xl border border-dashed p-3" style={{ borderColor: `${color}40`, background: `${color}08` }}>
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-gray-500"><Paperclip size={13} aria-hidden /> Receipts & attachments {files.length ? `(${files.length})` : ''}</p>
      {files.length ? (
        <ul className="space-y-1.5">
          {files.map((a) => <FileLine key={a.id} name={a.name} sub={addedSub(a)} url={a.url} color={color} busy={busy} onRemove={manage ? () => void remove(a) : undefined} />)}
        </ul>
      ) : null}
      {manage && files.length < MAX_FILES ? (
        <>
          <input ref={input} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => void pick(e)} />
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="mt-1.5 w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl text-sm font-bold disabled:opacity-50" style={{ color }}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Paperclip size={16} aria-hidden />}
            {busy ? 'Working…' : 'Add receipt (photo or PDF)'}
          </button>
        </>
      ) : null}
      {err ? <p className="mt-2 text-xs text-red-600">{err}</p> : null}
    </div>
  );
}

export function scoreTone(score: number | null) {
  if (score == null) return { label: 'Not enough data yet', cls: 'text-gray-400', bg: 'bg-gray-100' };
  if (score >= 75) return { label: 'Strong', cls: 'text-emerald-700', bg: 'bg-emerald-50' };
  if (score >= 50) return { label: 'Steady', cls: 'text-amber-700', bg: 'bg-amber-50' };
  return { label: 'Needs attention', cls: 'text-red-700', bg: 'bg-red-50' };
}

export function PerformanceCard({ p, color }: { p: Performance; color: string }) {
  const tone = scoreTone(p.score);
  const Bar = ({ label, value, detail }: { label: string; value: number | null; detail: string }) => (
    <div>
      <div className="flex items-baseline justify-between text-sm"><span className="font-bold text-gray-700">{label}</span><span className="font-black" style={{ color: value == null ? '#9ca3af' : color }}>{pct(value)}</span></div>
      <div className="mt-1 h-2 rounded-full bg-gray-100 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${(value || 0) * 100}%`, background: color }} /></div>
      <p className="mt-1 text-[11px] text-gray-400">{detail}</p>
    </div>
  );
  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-black text-[#0d1a14]"><Gauge size={18} className="text-[#b8862f]" aria-hidden /> Department health</h3>
          <p className="text-xs text-gray-400 mt-0.5">Last 90 days</p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-black" style={{ color: p.score == null ? '#9ca3af' : color }}>{p.score ?? '—'}</p>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tone.bg} ${tone.cls}`}>{tone.label}</span>
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Bar label="Attendance" value={p.attendanceRate} detail={p.sessions ? `${p.sessions} session${p.sessions === 1 ? '' : 's'} recorded` : 'No sessions recorded'} />
        <Bar label="Activities done" value={p.completionRate} detail={p.activitiesApproved ? `${p.activitiesCompleted} of ${p.activitiesApproved} marked done` : 'No past activities'} />
        <Bar label="Monthly reports" value={p.reportRate} detail={`${p.reportsSubmitted} of the last ${p.reportsDue} months`} />
      </div>
      <p className="mt-4 text-[11px] text-gray-400">Score: attendance 40%, activities 30%, reports 30%. Parts without data are left out.{p.openRequisitions ? ` · ${p.openRequisitions} open requisition${p.openRequisitions === 1 ? '' : 's'}` : ''}</p>
    </section>
  );
}

export function ReportBody({ r }: { r: Report }) {
  return (
    <div className="space-y-3">
      {SECTIONS.filter((s) => r[s.key]).map((s) => (
        <div key={s.key}>
          <p className="text-[11px] font-black uppercase tracking-wider text-gray-400">{s.label}</p>
          <p className="text-sm text-gray-700 whitespace-pre-line">{r[s.key]}</p>
        </div>
      ))}
    </div>
  );
}

export default function Reports({ data, onSave, onReload }: { data: DepartmentDetail; onSave: Save; onReload?: () => Promise<void> }) {
  const { can, me, department: d } = data;
  const [form, setForm] = useState<{ open: boolean; edit?: Report }>({ open: false });
  const [openId, setOpenId] = useState('');
  if (!data.phase3Ready) return <Notice text="Reports need a one-time setup. Ask your developer to run plcc_departments_phase3.sql in Supabase." />;
  const reports = data.reports || [];

  const canWrite = Boolean(can['reports.submit'] && d.isActive);
  const writeButton = canWrite ? <PrimaryAction color={d.color} icon={<FilePlus2 size={16} aria-hidden />} label="Write report" onClick={() => setForm({ open: true })} /> : undefined;
  const count = (st: Report['status']) => reports.filter((r) => r.status === st).length;

  return (
    <TabLayout
      color={d.color}
      icon={<BarChart3 size={22} />}
      title="Reports"
      subtitle="Monthly and quarterly reports to the Pastors and the Apostle."
      action={writeButton}
      stats={
        <>
          <StatTile label="Awaiting review" value={count('SUBMITTED')} highlight={count('SUBMITTED') > 0} />
          <StatTile label="Reviewed" value={count('REVIEWED')} color={d.color} />
          <StatTile label="Returned" value={count('RETURNED')} highlight={count('RETURNED') > 0} />
          <StatTile label="Health score" value={data.performance?.score ?? '—'} color={data.performance?.score != null ? d.color : undefined} hint="Last 90 days" />
        </>
      }
      aside={
        <>
          <StepsCard
            title="How reports work"
            color={d.color}
            steps={['The Head writes a report each month (or quarter).', 'A Pastor or the Apostle reviews it.', 'If something is missing, it is returned with a note to fix and resend.']}
          />
          {me.isOversight ? <NoteCard icon={<Info size={14} />}>Review reports from every department at once in <b>Approvals</b>.</NoteCard> : null}
          <ThisMonth data={data} />
        </>
      }
    >
    <div className="space-y-5">
      {data.performance ? <PerformanceCard p={data.performance} color={d.color} /> : null}

      {reports.length ? (
        <ul className="space-y-3">
          {reports.map((r) => (
            <li key={r.id} className="rounded-2xl border border-gray-100 bg-white shadow-[0_1px_2px_rgba(13,26,20,0.04)] hover:border-gray-200 transition-colors">
              <button type="button" onClick={() => setOpenId(openId === r.id ? '' : r.id)} className="w-full text-left p-4 flex items-center gap-3">
                <span className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center" style={{ background: `${d.color}14`, color: d.color }}><BarChart3 size={20} aria-hidden /></span>
                <span className="flex-1 min-w-0">
                  <span className="block font-black text-[#0d1a14] truncate">{r.title}</span>
                  <span className="block text-xs text-gray-400">By {r.submittedByName} · {new Date(r.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                <ChevronDown size={16} className={`shrink-0 text-gray-400 transition-transform ${openId === r.id ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {openId === r.id ? (
                <div className="px-4 pb-4 border-t border-gray-50 pt-3">
                  {r.status === 'RETURNED' && r.reviewNote ? <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800"><b>{r.reviewedByName}:</b> {r.reviewNote}</p> : null}
                  {r.status === 'REVIEWED' ? <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Reviewed by {r.reviewedByName}{r.reviewNote ? `: ${r.reviewNote}` : ''}</p> : null}
                  <ReportBody r={r} />
                  <ReportFiles r={r} color={d.color} onSave={onSave} canManage={Boolean(me.isFullRights || me.isOversight || ((can['reports.submit'] || r.submittedBy === data.me_id) && r.status !== 'REVIEWED'))} />
                  <ReviewActions r={r} data={data} onSave={onSave} onEdit={() => setForm({ open: true, edit: r })} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          color={d.color}
          icon={<BarChart3 size={28} />}
          title="No reports yet"
          text={can['reports.submit'] ? 'Write your first monthly report.' : 'Reports from this department will show here.'}
          action={writeButton}
        />
      )}
    </div>
      {form.open ? <ReportForm color={d.color} departmentId={d.id} edit={form.edit} onClose={() => setForm({ open: false })} onSave={onSave} onReload={onReload} /> : null}
    </TabLayout>
  );
}

export function ReviewActions({ r, data, onSave, onEdit, departmentId }: { r: Report; data?: DepartmentDetail; onSave: Save; onEdit?: () => void; departmentId?: string }) {
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const isOversight = data ? data.me.isOversight : true;
  const mine = data ? r.submittedBy === data.me_id : false;
  const canEdit = data && data.can['reports.submit'] && r.status !== 'REVIEWED';
  const canReview = isOversight && r.status === 'SUBMITTED' && !mine;
  // Dec 4: the Head deletes a report not yet reviewed (e.g. a duplicate); admins any report.
  const structure = Boolean(data && (data.me.isStructureAdmin || data.me.isFullRights));
  const canDelete = Boolean(data) && (structure || (data!.myRole === 'HEAD' && r.status !== 'REVIEWED'));
  const remove = async () => {
    if (!window.confirm(`Delete “${r.title}”? Its receipts are deleted too. This cannot be undone.`)) return;
    setBusy(true);
    setErr('');
    try { await onSave({ action: 'report_delete', reportId: r.id }, 'Report deleted'); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const run = async (decision: 'REVIEWED' | 'RETURNED') => {
    setBusy(true);
    setErr('');
    try { await onSave({ action: 'report_review', reportId: r.id, decision, note, ...(departmentId ? { id: departmentId } : {}) }, decision === 'REVIEWED' ? 'Marked as reviewed' : 'Returned'); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  if (!canReview && !canEdit && !canDelete) return null;
  return (
    <div className="mt-4 border-t border-gray-50 pt-3">
      {err ? <p className="mb-2 text-sm text-red-600">{err}</p> : null}
      {returning ? (
        <div>
          <textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} placeholder="What should be added or changed?" className="w-full rounded-xl border border-gray-200 p-3 text-base" />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setReturning(false)} className="min-h-[40px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">Cancel</button>
            <button type="button" disabled={busy || note.trim().length < 3} onClick={() => void run('RETURNED')} className="min-h-[40px] px-4 rounded-xl bg-red-600 text-sm font-bold text-white disabled:opacity-40">Return</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canReview ? (
            <>
              <button type="button" disabled={busy} onClick={() => void run('REVIEWED')} className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-sm font-bold text-white flex items-center gap-1.5 disabled:opacity-50"><CheckCircle2 size={16} aria-hidden /> Mark reviewed</button>
              <button type="button" disabled={busy} onClick={() => setReturning(true)} className="min-h-[44px] px-4 rounded-xl bg-red-50 text-sm font-bold text-red-700 flex items-center gap-1.5"><RotateCcw size={15} aria-hidden /> Return</button>
            </>
          ) : null}
          {canEdit && onEdit ? <button type="button" onClick={onEdit} className="min-h-[44px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">{r.status === 'RETURNED' ? 'Update & resubmit' : 'Edit'}</button> : null}
          {canDelete ? <button type="button" disabled={busy} onClick={() => void remove()} className="min-h-[44px] px-4 rounded-xl text-sm font-bold text-red-600 hover:bg-red-50 flex items-center gap-1.5 sm:ml-auto disabled:opacity-50"><Trash2 size={15} aria-hidden /> Delete</button> : null}
        </div>
      )}
    </div>
  );
}

function ReportForm({ color, departmentId, edit, onClose, onSave, onReload }: { color: string; departmentId: string; edit?: Report; onClose: () => void; onSave: Save; onReload?: () => Promise<void> }) {
  const today = kampalaParts(new Date().toISOString()).date;
  const lastMonth = (() => { const [y, m] = today.split('-').map(Number); const pm = m === 1 ? 12 : m - 1; return `${m === 1 ? y - 1 : y}-${String(pm).padStart(2, '0')}`; })();
  const [periodType, setPeriodType] = useState<ReportType>(edit?.periodType || 'MONTHLY');
  const [month, setMonth] = useState(edit && edit.periodType !== 'SPECIAL' ? edit.periodStart.slice(0, 7) : lastMonth);
  const [special, setSpecial] = useState(edit?.periodType === 'SPECIAL' ? edit.periodStart : today);
  const [title, setTitle] = useState(edit?.periodType === 'SPECIAL' ? edit.title : '');
  const [fields, setFields] = useState(() => Object.fromEntries(SECTIONS.map((s) => [s.key, edit?.[s.key] || ''])) as Record<string, string>);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  // Receipts: ones already on the report (when updating) and new ones picked here.
  const [existing, setExisting] = useState<ReportAttachment[]>(edit?.attachments || []);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const room = MAX_FILES - existing.length - picked.length;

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
  const removeExisting = async (a: ReportAttachment) => {
    if (!edit || !window.confirm(`Remove ${a.name}?`)) return;
    setErr('');
    try {
      await departmentsApi.post({ id: departmentId, action: 'report_attach_remove', reportId: edit.id, attachmentId: a.id });
      setExisting((x) => x.filter((y) => y.id !== a.id));
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const body = { action: 'report_submit', reportId: edit?.id, periodType, periodStart: periodType === 'SPECIAL' ? special : `${month}-01`, title, ...fields };
    const done = edit ? 'Report resubmitted' : 'Report submitted';
    try {
      if (!picked.length) {
        await onSave(body, done);
        onClose();
        return;
      }
      // Save the report first (to get its id), then upload each receipt to it.
      setStatus('Saving report…');
      const res = await departmentsApi.post({ id: departmentId, ...body });
      const reportId = res.id || edit?.id;
      let failed = 0;
      for (let i = 0; i < picked.length; i += 1) {
        setStatus(`Uploading receipt ${i + 1} of ${picked.length}…`);
        try {
          const { key: _k, ...payload } = picked[i];
          await departmentsApi.post({ id: departmentId, action: 'report_attach', reportId, ...payload });
        } catch {
          failed += 1;
        }
      }
      if (onReload) await onReload();
      if (failed) {
        // The report is saved; say which part did not go through.
        setErr(`Report saved, but ${failed} receipt${failed === 1 ? '' : 's'} could not be uploaded. Open the report and add ${failed === 1 ? 'it' : 'them'} again.`);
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

  return (
    <div className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-black/40" onClick={() => !busy && onClose()}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="sticky -top-6 z-10 -mx-6 -mt-6 mb-1 flex items-center justify-between bg-white px-6 pt-6 pb-3 border-b border-gray-50">
          <h2 className="text-xl font-black text-[#0d1a14]">{edit ? 'Update report' : 'Write a report'}</h2>
          <button type="button" onClick={onClose} className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center" aria-label="Close"><X size={18} /></button>
        </div>
        {edit?.status === 'RETURNED' && edit.reviewNote ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800"><b>Requested:</b> {edit.reviewNote}</p> : null}
        <div className="mt-4 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Report type">
          {(['MONTHLY', 'QUARTERLY', 'SPECIAL'] as ReportType[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={periodType === t} onClick={() => setPeriodType(t)} className={`min-h-[44px] rounded-xl text-sm font-bold border ${periodType === t ? 'text-white border-transparent' : 'border-gray-200 text-gray-600 bg-white'}`} style={periodType === t ? { background: color } : undefined}>
              {t === 'MONTHLY' ? 'Monthly' : t === 'QUARTERLY' ? 'Quarterly' : 'Special'}
            </button>
          ))}
        </div>
        {periodType === 'SPECIAL' ? (
          <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Christmas outreach report" className="min-h-[48px] rounded-xl border border-gray-200 px-3 text-base" aria-label="Title" />
            <input type="date" value={special} onChange={(e) => setSpecial(e.target.value)} className="min-h-[48px] rounded-xl border border-gray-200 px-2 text-sm" aria-label="Date" />
          </div>
        ) : (
          <label className="block mt-3 text-sm font-bold text-gray-700">{periodType === 'MONTHLY' ? 'Month' : 'Any month in the quarter'}
            <input type="month" max={today.slice(0, 7)} value={month} onChange={(e) => setMonth(e.target.value)} className="mt-1 w-full min-h-[48px] rounded-xl border border-gray-200 px-3 text-base font-normal" />
          </label>
        )}
        {SECTIONS.map((s) => (
          <label key={s.key} className="block mt-3 text-sm font-bold text-gray-700">{s.label} {s.key !== 'summary' ? <span className="font-normal text-gray-400">(optional)</span> : null}
            <textarea required={s.key === 'summary'} maxLength={3000} rows={s.key === 'summary' ? 4 : 3} value={fields[s.key]} onChange={(e) => setFields((f) => ({ ...f, [s.key]: e.target.value }))} placeholder={s.hint} className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-base font-normal" />
          </label>
        ))}
        <div className="mt-4 rounded-2xl border border-dashed p-3" style={{ borderColor: `${color}40`, background: `${color}08` }}>
          <p className="text-sm font-bold text-gray-700">Receipts & attachments <span className="font-normal text-gray-400">(optional)</span></p>
          <p className="text-xs text-gray-500">Photos or PDFs of receipts for money spent this period. Up to {MAX_FILES}, 3 MB each.</p>
          {existing.length || picked.length ? (
            <ul className="mt-2 space-y-1.5">
              {existing.map((a) => <FileLine key={a.id} name={a.name} sub={addedSub(a)} url={a.url} color={color} busy={busy} onRemove={() => void removeExisting(a)} />)}
              {picked.map((p) => <FileLine key={p.key} name={p.fileName} sub="Will upload when you submit" color={color} busy={busy} onRemove={() => setPicked((x) => x.filter((y) => y.key !== p.key))} />)}
            </ul>
          ) : null}
          <input ref={fileInput} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => void pickFiles(e)} />
          {room > 0 ? (
            <button type="button" disabled={busy || reading} onClick={() => fileInput.current?.click()} className="mt-2 w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold disabled:opacity-50" style={{ color }}>
              {reading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Paperclip size={16} aria-hidden />}
              {reading ? 'Preparing…' : existing.length || picked.length ? 'Add another receipt' : 'Add receipt (photo or PDF)'}
            </button>
          ) : <p className="mt-2 text-center text-xs text-gray-400">That is the most a report can have.</p>}
        </div>
        {err ? <p className="mt-3 text-sm text-red-600">{err}</p> : null}
        <button type="submit" disabled={busy || reading} className="mt-5 w-full min-h-[48px] rounded-xl text-white font-bold disabled:opacity-50" style={{ background: color }}>{busy ? status || 'Submitting…' : edit ? 'Resubmit report' : 'Submit report'}</button>
        <p className="mt-2 text-center text-xs text-gray-400">Goes to the Pastors and the Apostle for review.</p>
      </form>
    </div>
  );
}

/** Dec 4: this month's numbers, each linking to its tab — handy when writing a report. */
function ThisMonth({ data }: { data: DepartmentDetail }) {
  const nav = useDeptNav();
  if (!nav) return null;
  const d = data.department;
  const month = kampalaParts(new Date().toISOString()).date.slice(0, 7);
  const inMonth = (iso?: string | null) => Boolean(iso) && kampalaParts(String(iso)).date.slice(0, 7) === month;
  const rows: { key: 'activities' | 'attendance' | 'requisitions'; icon: React.ReactNode; label: string; value: string }[] = [];
  if (nav.visible.has('activities') && data.activities) {
    const done = data.activities.filter((a) => a.status === 'COMPLETED' && inMonth(a.startsAt)).length;
    const planned = data.activities.filter((a) => (a.status === 'APPROVED' || a.status === 'COMPLETED') && inMonth(a.startsAt)).length;
    rows.push({ key: 'activities', icon: <CalendarDays size={16} />, label: 'Activities', value: `${done} done of ${planned}` });
  }
  if (nav.visible.has('attendance') && data.attendance) {
    const ss = data.attendance.filter((x) => x.heldOn.slice(0, 7) === month);
    const p = ss.reduce((t, x) => t + x.present, 0);
    const a = ss.reduce((t, x) => t + x.absent, 0);
    rows.push({ key: 'attendance', icon: <CalendarCheck size={16} />, label: 'Attendance', value: ss.length ? `${pct(p + a ? p / (p + a) : null)} · ${ss.length} session${ss.length === 1 ? '' : 's'}` : 'No sessions yet' });
  }
  if (nav.visible.has('requisitions') && data.requisitions) {
    const paid = data.requisitions.filter((r) => r.status === 'PAID' && inMonth(r.paidAt));
    rows.push({ key: 'requisitions', icon: <Wallet size={16} />, label: 'Money paid', value: fmtUgx(paid.reduce((t, r) => t + r.amountUgx, 0)) });
  }
  if (!rows.length) return null;
  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-2 shadow-[0_1px_2px_rgba(13,26,20,0.04)]">
      <p className="px-3 pt-3 pb-1 text-sm font-black text-[#0d1a14]">Helpful when writing your report</p>
      <p className="px-3 pb-2 text-xs text-gray-400">This month so far</p>
      <ul>
        {rows.map((r) => (
          <li key={r.key}>
            <button type="button" onClick={() => nav.open(r.key)} className="w-full min-h-[52px] flex items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-gray-50">
              <span className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center" style={{ background: `${d.color}14`, color: d.color }} aria-hidden>{r.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-gray-500">{r.label}</span>
                <span className="block text-sm font-black text-[#0d1a14] truncate">{r.value}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-gray-300" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
