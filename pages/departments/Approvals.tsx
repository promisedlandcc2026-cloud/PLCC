import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, Banknote, CalendarDays, Check, CheckCheck, ChevronDown, CheckCircle, ClipboardList, Clock3, Eye, FileText, GitBranch, Layers, Loader2, RotateCcw, Search, X } from 'lucide-react';
import { departmentsApi, type Activity, type Report, type Requisition } from '../../lib/departments';
import { ActivityMeta, DateBlock } from './Activities';
import { DeptIcon } from './DeptIcon';
import { ReqCard } from './Requisitions';
import { ReportBody, ReportFiles, ReviewActions } from './Reports';

/**
 * One place for everything waiting on you: activities and reports (Pastors and the Apostle),
 * requisitions at your stage (Heads, Finance, Pastors), and approved requisitions to pay (Finance).
 */
type Tab = 'activities' | 'requisitions' | 'reports';
type Data = Awaited<ReturnType<typeof departmentsApi.approvals>>;

export default function Approvals() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await departmentsApi.approvals());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const flash = (msg: string) => { setToast(msg); window.setTimeout(() => setToast(''), 2500); };
  const save = async (body: Record<string, unknown>, done?: string) => {
    await departmentsApi.post(body);
    await load();
    if (done) flash(done);
  };

  const counts = { activities: data?.activities.length || 0, requisitions: data?.requisitions.length || 0, reports: data?.reports.length || 0 };
  const tabs: { key: Tab; label: string; icon: React.ReactNode; show: boolean }[] = [
    { key: 'activities', label: 'Activities', icon: <CalendarDays size={16} />, show: Boolean(data?.roles.oversight) },
    { key: 'requisitions', label: 'Requisitions', icon: <Banknote size={16} />, show: Boolean(data?.phase3Ready) },
    { key: 'reports', label: 'Reports', icon: <BarChart3 size={16} />, show: Boolean(data?.roles.oversight && data?.phase3Ready) },
  ];
  const visible = tabs.filter((t) => t.show);
  const requested = params.get('tab') as Tab | null;
  const firstWithItems = visible.find((t) => counts[t.key] > 0)?.key;
  const tab: Tab = requested && visible.some((t) => t.key === requested) ? requested : firstWithItems || visible[0]?.key || 'activities';
  const total = counts.activities + counts.requisitions + counts.reports;

  const departments = new Map<string, string>();
  for (const item of [...(data?.activities || []), ...(data?.requisitions || []), ...(data?.reports || [])]) {
    if (item.department) departments.set(item.departmentId, item.department.name);
  }
  const term = query.trim().toLowerCase();
  const selectedDepartment = departments.has(department) ? department : '';
  const matches = (item: Activity | Report | Requisition) => {
    const details = 'purpose' in item ? item.purpose : 'description' in item ? item.description : item.summary;
    return (!selectedDepartment || item.departmentId === selectedDepartment)
      && [item.title, item.department?.name, details].some((value) => value?.toLowerCase().includes(term));
  };
  const history = data?.history;
  const stats = [
    { label: 'Pending', value: data && total, icon: ClipboardList, color: 'bg-[#e5f2dd] text-[#185134]' },
    { label: 'Approved', value: history?.approved, icon: CheckCircle, color: 'bg-white text-[#185134]' },
    { label: 'Returned', value: history?.returned, icon: RotateCcw, color: 'bg-white text-[#815514]' },
    { label: 'Decisions this month', value: history && history.approved + history.returned, icon: BarChart3, color: 'bg-white text-[#185134]' },
  ];

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 pb-24 pt-4 sm:px-6">
      <div aria-hidden="true" className="flex min-h-[142px] items-center overflow-hidden rounded-2xl bg-[#0b3326] bg-cover bg-[position:65%_75%] px-6 py-4 text-white sm:min-h-[clamp(165px,18vw,260px)] sm:px-10"
        style={{ backgroundImage: 'linear-gradient(90deg, #082f23ed 0%, #082f23b3 28%, transparent 72%), url(/images/departments/banner-approvals.jpg)' }}>
        <span className="font-serif text-2xl font-bold leading-none sm:text-3xl">Department <span className="mt-1 block text-4xl text-[#f0c45d] sm:text-5xl">Approvals</span></span>
      </div>
      <header className="my-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <button type="button" onClick={() => navigate('/departments')} className="inline-flex min-h-[40px] items-center gap-2 text-sm font-bold text-[#385347]">
            <ArrowLeft size={16} aria-hidden /> All departments
          </button>
          <h1 className="text-3xl font-black tracking-tight text-[#0d1a14]">Approval Mailbox</h1>
          <p className="mt-1 text-sm text-gray-600">{data ? (total ? `${total} waiting for you across all departments.` : 'Nothing waiting for you.') : 'Requests waiting for your review.'}</p>
        </div>
        <dl aria-label="Your approval totals" className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4 xl:w-auto">
          {stats.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className={`flex items-center gap-3 rounded-2xl border border-[#e8e9e2] px-3 py-3 sm:px-4 ${color}`}>
              <Icon size={25} className="shrink-0" aria-hidden />
              <div><dt className="text-xs font-semibold">{label}</dt><dd className="text-2xl font-black tabular-nums leading-tight">{value ?? '—'}</dd></div>
            </div>
          ))}
        </dl>
      </header>

      {error ? <p className="mt-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">{error}</p> : null}
      {!data && !error ? <div className="flex justify-center py-20 text-gray-400"><Loader2 className="animate-spin" aria-label="Loading" /></div> : null}

      {data && (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#e7e6dd] bg-white p-2 shadow-sm 2xl:flex-row 2xl:items-center">
          <nav className="flex min-w-0 gap-1 overflow-x-auto rounded-xl bg-[#f4f5ef] p-1" aria-label="Approval types">
            {visible.map((t) => (
              <button key={t.key} type="button" onClick={() => setParams({ tab: t.key }, { replace: true })}
                aria-current={tab === t.key ? 'page' : undefined}
                className={`inline-flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#b8862f] sm:gap-2 sm:px-4 sm:text-sm ${tab === t.key ? 'bg-[#0f3d2c] text-white shadow-sm' : 'text-[#42584c] hover:bg-white'}`}>
                <span className="hidden sm:block" aria-hidden>{t.icon}</span>
                {t.label}
                {counts[t.key] > 0 && <span className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${tab === t.key ? 'bg-white text-[#0f3d2c]' : 'bg-[#e5eade] text-[#244938]'}`}>{counts[t.key]}</span>}
              </button>
            ))}
          </nav>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] 2xl:ml-auto 2xl:w-[420px]">
            <label className="relative flex min-w-0 items-center rounded-xl border border-[#e2e7df] bg-[#fafbf8] px-3 focus-within:border-[#456554] focus-within:ring-1 focus-within:ring-[#456554]">
              <Layers size={17} className="pointer-events-none shrink-0 text-[#385347]" aria-hidden />
              <select aria-label="Filter by department" value={selectedDepartment} onChange={(e) => setDepartment(e.target.value)}
                className="min-h-[46px] w-full min-w-0 appearance-none truncate bg-transparent pl-2 pr-5 text-sm font-medium text-[#20362b] focus:outline-none">
                <option value="">All departments</option>
                {[...departments].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-3 text-[#385347]" aria-hidden />
            </label>
            <div className="relative flex min-w-0 items-center rounded-xl border border-[#e2e7df] bg-[#fafbf8] px-3 focus-within:border-[#456554] focus-within:ring-1 focus-within:ring-[#456554]">
              <Search size={17} className="shrink-0 text-[#385347]" aria-hidden />
              <input type="search" aria-label="Search approvals" placeholder="Search approvals…" value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-[46px] w-full min-w-0 bg-transparent pl-2 pr-8 text-sm text-[#20362b] placeholder:text-[#68776f] focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear approval search"
                className="absolute right-0.5 grid h-11 w-11 place-items-center rounded-lg text-[#52665a] hover:bg-[#edf1ea] focus-visible:outline focus-visible:outline-2">
                <X size={16} aria-hidden />
              </button>}
            </div>
          </div>
        </div>
      )}

      {data ? (
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,34%)]">
          <div className="min-w-0">
            {!data[tab].some(matches) && (term || selectedDepartment) ? <Empty text="No requests match these filters." /> : <>
              {tab === 'activities' && <ActivityQueue items={data.activities.filter(matches)} onSave={save} navigate={navigate} />}
              {tab === 'requisitions' && (data.requisitions.length ? (
                <ul className="space-y-3">
                  {data.requisitions.filter(matches).map((r: Requisition) => (
                    <li key={r.id}>
                      <DeptChip d={r.department} onClick={() => navigate(`/departments/${r.departmentId}?tab=requisitions`)} />
                      <ReqCard r={r} onSave={save} departmentId={r.departmentId} actor={{ ...data.roles, head: data.roles.head && r.status === 'PENDING_HEAD' }} />
                    </li>
                  ))}
                </ul>
              ) : <Empty text={data.roles.finance ? 'No requisitions to check or pay.' : 'No requisitions waiting for you.'} />)}
              {tab === 'reports' && <ReportQueue items={data.reports.filter(matches)} onSave={save} navigate={navigate} />}
            </>}
          </div>
          <aside className="space-y-4">
            <section className="overflow-hidden rounded-2xl border border-[#ead8aa] bg-[#fffaf0]">
              <h2 className="flex items-center gap-2 bg-[#fbefd2] px-4 py-3 font-extrabold"><GitBranch size={19} aria-hidden /> Approval Workflow</h2>
              <ol className="grid grid-cols-2 gap-3 p-4 text-center text-xs font-semibold sm:grid-cols-4">
                {(tab === 'requisitions' ? ['Submitted', 'Department review', 'Finance review', 'Leadership approval'] : ['Submitted', 'Department request', 'Leadership review', 'Decision recorded']).map((stage, index) => (
                  <li key={stage} className="flex flex-col items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-[#f5e4b8] text-[#614608]" aria-hidden>{index === 3 ? <Check size={17} /> : <FileText size={17} />}</span>
                    {stage}
                  </li>
                ))}
              </ol>
            </section>
            <section className="overflow-hidden rounded-2xl border border-[#ead8aa] bg-white shadow-sm">
              <div className="flex items-center justify-between gap-2 bg-[#fff7e6] px-4 py-2">
                <h2 className="flex items-center gap-2 font-extrabold"><Clock3 size={19} aria-hidden /> Your recent activity</h2>
                {history && history.recent.length > 3 && <button type="button" aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)} className="min-h-[44px] text-xs font-bold text-[#0f5739]">{showHistory ? 'Show fewer' : 'Show more'}</button>}
              </div>
              {history?.recent.length ? (
                <ul className="divide-y divide-[#efeee9] px-4">
                  {history.recent.slice(0, showHistory ? 12 : 3).map((entry) => (
                    <li key={entry.id} className="flex items-center gap-3 py-3 text-sm">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${entry.outcome === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
                        {entry.outcome === 'approved' ? <Check size={17} aria-hidden /> : <RotateCcw size={17} aria-hidden />}
                      </span>
                      <div className="min-w-0"><p className="break-words font-bold">{entry.title} · {entry.outcome === 'approved' ? 'Approved' : 'Returned'}</p><time dateTime={entry.createdAt} className="text-xs text-gray-600">{new Date(entry.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time></div>
                    </li>
                  ))}
                </ul>
              ) : <p className="p-4 text-sm text-gray-600">{history ? 'No approval decisions recorded yet.' : 'Approval history is unavailable.'}</p>}
            </section>
          </aside>
        </div>
      ) : null}

      {toast ? (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#0d1a14] px-5 py-3 text-sm font-bold text-white shadow-lg flex items-center gap-2">
          <Check size={16} aria-hidden /> {toast}
        </div>
      ) : null}
    </div>
  );
}

function DeptChip({ d, onClick }: { d?: { name: string; color: string; icon: string }; onClick: () => void }) {
  if (!d) return null;
  return (
    <button type="button" onClick={onClick} className="mb-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: `${d.color}14`, color: d.color }}>
      <DeptIcon name={d.icon} size={13} /> {d.name}
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center">
      <span className="mx-auto h-14 w-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><CheckCheck size={26} aria-hidden /></span>
      <p className="mt-3 font-black text-[#0d1a14]">All caught up</p>
      <p className="text-sm text-gray-500 mt-1">{text}</p>
    </div>
  );
}

function ActivityQueue({ items, onSave, navigate }: { items: Activity[]; onSave: (b: Record<string, unknown>, d?: string) => Promise<void>; navigate: (p: string) => void }) {
  const [busy, setBusy] = useState('');
  const [sendBack, setSendBack] = useState('');
  const [detailsId, setDetailsId] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  if (!items.length) return <Empty text="No activities waiting for approval." />;
  const decide = async (a: Activity, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(a.id);
    setErr((p) => ({ ...p, [a.id]: '' }));
    try {
      await onSave({ action: 'activity_decide', id: a.departmentId, activityId: a.id, decision, note: decision === 'REJECTED' ? note : undefined }, decision === 'APPROVED' ? `Approved “${a.title}”` : `Sent back “${a.title}”`);
      setSendBack('');
      setNote('');
    } catch (e) {
      setErr((p) => ({ ...p, [a.id]: (e as Error).message }));
    } finally {
      setBusy('');
    }
  };
  return (
    <ul className="space-y-3">
      {items.map((a) => {
        const color = a.department?.color || '#0f3d2c';
        return (
          <li key={a.id} className="rounded-2xl border border-l-4 border-gray-100 bg-white p-4 shadow-sm" style={{ borderLeftColor: color }}>
            <span className="float-right rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">Pending approval</span>
            <DeptChip d={a.department} onClick={() => navigate(`/departments/${a.departmentId}?tab=activities`)} />
            <div className="mt-2 flex gap-3">
              <DateBlock iso={a.startsAt} color={color} />
              <div className="flex-1 min-w-0">
                <p className="font-black text-[#0d1a14]">{a.title}</p>
                <ActivityMeta a={a} />
                {a.description ? <p className="mt-2 text-sm text-gray-600 whitespace-pre-line">{a.description}</p> : null}
                <p className="mt-2 text-[11px] text-gray-400">Planned by {a.createdByName}</p>
              </div>
            </div>
            {err[a.id] ? <p className="mt-3 text-sm text-red-600">{err[a.id]}</p> : null}
            {sendBack === a.id ? (
              <div className="mt-3">
                <textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="What should the department change?" className="w-full rounded-xl border border-gray-200 p-3 text-base" />
                <div className="mt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => { setSendBack(''); setNote(''); }} className="min-h-[44px] px-4 rounded-xl bg-gray-100 text-sm font-bold text-gray-700">Cancel</button>
                  <button type="button" disabled={busy === a.id || note.trim().length < 3} onClick={() => void decide(a, 'REJECTED')} className="min-h-[44px] px-4 rounded-xl bg-red-600 text-sm font-bold text-white disabled:opacity-40">Send back</button>
                </div>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-50 pt-3 sm:grid-cols-3">
                <button type="button" disabled={busy === a.id} onClick={() => void decide(a, 'APPROVED')} className="min-h-[48px] rounded-xl bg-emerald-600 text-sm font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-50">
                  {busy === a.id ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} aria-hidden />} Approve
                </button>
                <button type="button" disabled={busy === a.id} onClick={() => { setSendBack(a.id); setNote(''); }} className="min-h-[48px] rounded-xl bg-red-50 text-sm font-bold text-red-700 flex items-center justify-center gap-1.5">
                  <RotateCcw size={15} aria-hidden /> Send back
                </button>
                <button type="button" className="col-span-2 flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#688578] text-sm font-bold text-[#174534] sm:col-span-1"
                  aria-expanded={detailsId === a.id} aria-controls={`approval-details-${a.id}`}
                  onClick={() => setDetailsId(detailsId === a.id ? '' : a.id)}>
                  <Eye size={16} aria-hidden /> {detailsId === a.id ? 'Hide details' : 'View details'}
                </button>
              </div>
            )}
            {detailsId === a.id && (
              <div id={`approval-details-${a.id}`} className="mt-3 rounded-xl bg-[#f7f6f1] p-3 text-sm">
                <p><strong>Calendar visibility</strong> · {a.visibleToChurch ? 'Whole church' : 'Department'}</p>
                <button type="button" className="mt-1 min-h-[44px] font-bold text-[#174534] underline"
                  onClick={() => navigate(`/departments/${a.departmentId}?tab=activities`)}>Open department activities</button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ReportQueue({ items, onSave, navigate }: { items: Report[]; onSave: (b: Record<string, unknown>, d?: string) => Promise<void>; navigate: (p: string) => void }) {
  const [openId, setOpenId] = useState(items[0]?.id || '');
  if (!items.length) return <Empty text="No reports waiting for review." />;
  return (
    <ul className="space-y-3">
      {items.map((r) => (
        <li key={r.id} className="rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="p-4 pb-0"><DeptChip d={r.department} onClick={() => navigate(`/departments/${r.departmentId}?tab=reports`)} /></div>
          <button type="button" onClick={() => setOpenId(openId === r.id ? '' : r.id)} className="w-full text-left px-4 pb-4 pt-1 flex items-center gap-3">
            <span className="flex-1 min-w-0">
              <span className="block font-black text-[#0d1a14]">{r.title}</span>
              <span className="block text-xs text-gray-400">By {r.submittedByName} · {new Date(r.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
            </span>
            <ChevronDown size={16} className={`shrink-0 text-gray-400 transition-transform ${openId === r.id ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          {openId === r.id ? (
            <div className="px-4 pb-4 border-t border-gray-50 pt-3">
              <ReportBody r={r} />
              <ReportFiles r={r} color={r.department?.color || '#0d6e4f'} canManage={false} />
              <ReviewActions r={r} onSave={onSave} departmentId={r.departmentId} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
