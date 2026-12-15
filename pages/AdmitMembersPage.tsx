import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, Download, FileText, Info, Layers, Loader2, Mail, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { authedFetch } from '../lib/authedFetch';
import { isSignupEmail } from '../lib/signupEmail';

/**
 * PLCC ONE "Admit new members" (Nov 26 2026).
 * For Super Admins and anyone with the "Admit new members" right (Settings → Ka Link team).
 * The only thing this page can do is move a new sign-up from Pending to Member.
 */
type Duplicate = { id: string; name: string; contact: string; status: 'member' | 'waiting'; verified: boolean };
type Person = {
  id: string; name: string; contact: string; signedUpAt: string | null; path: 'new' | 'current' | null;
  photo?: {required:boolean; waived:boolean; url:string|null; reason:string|null; ready:boolean};
  verification?: ('email' | 'phone')[];
  /** Dec 3 2026: other accounts that look like the same person. */
  duplicates?: Duplicate[];
};

/** Plain-words advice for the Admissions team when someone signed up twice. */
function duplicateAdvice(p: Person): { tone: 'stop' | 'info'; text: string } | null {
  const d = p.duplicates || [];
  if (!d.length) return null;
  const first = d[0];
  const who = `${first.name} (${first.contact})`;
  if (first.status === 'member') {
    return { tone: 'stop', text: `Already a member as ${who}. This is a second account. No need to admit it.` };
  }
  const meVerified = Boolean(p.verification?.length);
  if (first.verified && !meVerified) {
    return { tone: 'stop', text: `Also signed up as ${who}, which is verified. Admit that one instead.` };
  }
  if (meVerified && !first.verified) {
    return { tone: 'info', text: `Also signed up as ${who} (not verified). Admit this one; the other copy can be ignored.` };
  }
  if (meVerified && first.verified) {
    return { tone: 'info', text: `Also signed up as ${who}. Both are verified: ask which one they use, and admit only that one.` };
  }
  return {
    tone: 'info',
    text: `Also signed up as ${who}. Neither is verified yet. Ask them which email or phone they use, and to sign in on PLCC ONE with the code sent there. That account turns verified and can be admitted; ignore the other.`,
  };
}

const PREVIEW_SIZE = 5;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function signupDate(value: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? dateFormat.format(timestamp) : '—';
}

function verificationLabel(person: Person) {
  return person.verification?.length
    ? person.verification.map((method) => method === 'email' ? 'Email verified' : 'Phone verified').join(' · ')
    : 'Verification needed';
}

function profileReminderEmail(person: Person): string | null {
  const recipient = person.contact.trim();
  if (!person.photo?.required || !person.photo.url || person.photo.ready || person.photo.reason || person.photo.waived ||
      !person.verification?.includes('email') || !isSignupEmail(recipient)) return null;

  const subject = 'Complete your PLCC ONE profile';
  const body = [
    `Hello ${person.name},`,
    'Your profile photo is saved. Please finish and submit your profile so Admissions can review your application.',
    'Sign in to PLCC ONE and choose Complete your profile, then select Submit profile at the end.',
    'https://one.plccone.org/#/onboarding',
    'Thank you,\r\nPLCC Admissions',
  ].join('\r\n\r\n');
  return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function downloadPendingCsv(people: Person[]) {
  const cell = (value: string) => {
    // Prevent spreadsheet apps from evaluating applicant-supplied text as formulas.
    const safeValue = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safeValue.replace(/"/g, '""') + '"';
  };
  const rows = [
    ['Member', 'Email or phone', 'Date signed up', 'Status'],
    ...people.map((p) => [p.name, p.contact, p.signedUpAt || '', verificationLabel(p)]),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF', rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'plcc-pending-verification.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const API = '/api/vault?resource=community&subResource=admissions';

const AdmitMembersPage: React.FC = () => {
  const navigate = useNavigate();
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [photoReview, setPhotoReview] = useState<{person: Person; action:'replace_photo'|'waive_photo'}>();
  const [reviewReason, setReviewReason] = useState('');
  const [admitted, setAdmitted] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(API);
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) { setDenied(true); return; }
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load new sign-ups.');
      setPeople(Array.isArray(data.people) ? data.people : []);
    } catch (e: any) {
      setError(e?.message || 'Could not load new sign-ups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const admit = async (p: Person) => {
    if (busyId) return;
    setBusyId(p.id);
    setError(null);
    try {
      const res = await authedFetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: p.id, photoUrl: p.photo?.url || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not admit this person.');
      setPeople((prev) => prev.filter((x) => x.id !== p.id));
      setAdmitted((prev) => [p.name, ...prev].slice(0, 5));
    } catch (e: any) {
      setError(e?.message || 'Could not admit this person.');
      if (/already admitted/i.test(String(e?.message))) setPeople((prev) => prev.filter((x) => x.id !== p.id));
    } finally {
      setBusyId(null);
    }
  };

  async function reviewPhoto(event: React.FormEvent) {
    event.preventDefault();
    if (!photoReview || busyId) return;
    const {person, action} = photoReview;
    setBusyId(person.id);
    setError(null);
    try {
      const response = await authedFetch(API, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({userId:person.id, action, reason:reviewReason, photoUrl:person.photo?.url}),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not save the photo review.');
      setPhotoReview(undefined);
      setReviewReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the photo review.');
    } finally { setBusyId(null); }
  }

  const pending = people.filter((p) => !p.verification?.length);
  const verified = people.filter((p) => p.verification?.length && p.photo?.ready !== false);
  const incomplete = people.filter((p) => p.verification?.length && p.photo?.ready === false);
  const visiblePending = showAll ? pending : pending.slice(0, PREVIEW_SIZE);
  const signupDates = pending.map((p) => p.signedUpAt ? Date.parse(p.signedUpAt) : NaN).filter(Number.isFinite);
  const dateRange = signupDates.length
    ? dateFormat.formatRange(Math.min(...signupDates), Math.max(...signupDates))
    : '—';
  const downloadPdf = async () => {
    if (exportingPdf || !pending.length) return;
    setExportingPdf(true);
    setPdfError(null);
    try {
      const [{ createPendingVerificationPdf }, response] = await Promise.all([
        import('../lib/admissionsPdf'),
        fetch('/images/awc-logo.png'),
      ]);
      if (!response.ok) throw new Error('PLCC logo could not be loaded.');
      const logo = new Uint8Array(await response.arrayBuffer());
      const rows = pending.map((person) => ({
        name: person.name,
        contact: person.contact || '—',
        signupDate: signupDate(person.signedUpAt),
        status: verificationLabel(person),
      }));
      createPendingVerificationPdf(rows, dateRange, logo).save('plcc-pending-verification.pdf');
    } catch {
      setPdfError('Could not download the PDF. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  const duplicatePairs = new Map<string, { applicant: Person; duplicate: Duplicate }>();
  for (const applicant of pending) {
    for (const duplicate of applicant.duplicates || []) {
      const key = [applicant.id, duplicate.id].sort().join(':');
      if (!duplicatePairs.has(key)) duplicatePairs.set(key, { applicant, duplicate });
    }
  }

  const renderTable = (rows: Person[], ready = false, review = ready) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-sm" aria-label={ready ? 'Ready to admit' : review ? 'Waiting for profile' : 'Pending verification'}>
        <thead className="bg-[#0d3a28] text-white">
          <tr>
            {['Member', 'Email or phone', 'Date signed up', 'Status', ...(review ? ['Action'] : [])].map((label) => (
              <th key={label} scope="col" className="px-5 py-3 font-bold">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const reminderEmail = review && !ready ? profileReminderEmail(p) : null;
            const canAdmit = ready || Boolean(review && p.verification?.length &&
              (p.photo?.waived || (p.photo?.url && !p.photo.reason)));
            const verifiedContact = Boolean(p.verification?.length);
            return (
              <tr key={p.id} className="border-t border-[#183729]/10 align-middle even:bg-[#f7f9f7]">
                <th scope="row" className="px-5 py-3 font-bold">
                  <div className="flex items-center gap-3">
                    {review && p.photo?.url && !p.photo.reason && !p.photo.waived
                      ? <a href={p.photo.url} target="_blank" rel="noreferrer" aria-label={`View ${p.name}’s profile photo`}>
                          <img src={p.photo.url} alt="" className="h-10 w-10 rounded-full object-cover"/>
                        </a>
                      : <UserRound size={40} aria-hidden className="shrink-0 rounded-full bg-[#dfeae1] p-2 text-[#234d38]" />}
                    <div>
                      {p.name}
                      {p.path && <span className="block text-xs font-medium text-[#52645a]">{p.path === 'new' ? 'New guest' : 'Current member'}</span>}
                      {canAdmit && duplicateAdvice(p) && (
                        <p data-testid="possible-duplicate" className="mt-2 text-xs font-medium text-amber-900">{duplicateAdvice(p)?.text}</p>
                      )}
                    </div>
                  </div>
                </th>
                <td className="break-all px-5 py-3">{p.contact || '—'}</td>
                <td className="whitespace-nowrap px-5 py-3">{signupDate(p.signedUpAt)}</td>
                <td className="px-5 py-3">
                  <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${verifiedContact ? 'bg-[#e4efe5] text-[#174a31]' : 'bg-[#fde7e4] text-[#8e231c]'}`}>
                    {verifiedContact ? <Check size={15} aria-hidden /> : <Mail size={15} aria-hidden />}
                    {verificationLabel(p)}
                  </span>
                  {review && p.photo?.required === false && !p.photo.url && (
                    <p className="mt-1 text-xs text-[#52645a]">Photo optional for this account</p>
                  )}
                  {review && p.photo?.required && <p className="mt-1 text-xs text-[#52645a]">
                    {p.photo.waived ? 'Photo exception granted' : p.photo.reason ? `Replacement requested · ${p.photo.reason}` :
                      !p.photo.url ? 'Waiting for a profile photo' : !p.photo.ready ? 'Photo uploaded · profile pending' : 'Photo submitted'}
                  </p>}
                </td>
                {review && (
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {canAdmit && <button type="button" onClick={() => void admit(p)} disabled={busyId !== null}
                        aria-label={`Admit ${p.name}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0d3a28] px-3 font-bold text-white disabled:opacity-60">
                        {busyId === p.id ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />}
                        Admit
                      </button>}
                      {reminderEmail && <a href={reminderEmail} aria-label={`Email reminder to ${p.name}`}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#dce4de] bg-white px-3 font-semibold">
                        <Mail size={16} aria-hidden /> Email reminder
                      </a>}
                    </div>
                    {p.photo?.required && !p.photo.waived && (
                      <details className="mt-1 text-xs text-[#52645a]">
                        <summary className="w-fit cursor-pointer rounded px-1 py-2 font-semibold">Photo options</summary>
                        <div className="flex flex-wrap gap-2 pb-1">
                          {p.photo.url && !p.photo.reason && <button type="button" disabled={busyId !== null} className="min-h-10 rounded-lg border border-[#dce4de] bg-white px-2"
                            onClick={() => {setReviewReason('');setPhotoReview({person:p,action:'replace_photo'});}}>Request replacement</button>}
                          <button type="button" disabled={busyId !== null} className="min-h-10 rounded-lg border border-[#dce4de] bg-white px-2"
                            onClick={() => {setReviewReason('');setPhotoReview({person:p,action:'waive_photo'});}}>Grant photo exception</button>
                        </div>
                      </details>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-[#112d20]">
      <header className="overflow-hidden rounded-b-[50%_1.5rem] border-b-[6px] border-[#dfad42] bg-[#08291d] bg-cover bg-[center_45%] text-white"
        style={{ backgroundImage: 'linear-gradient(90deg, #08291d 22%, #08291de0 48%, #08291d20 100%), url(/canaan-sunrise-road.png)' }}>
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-10">
          <div className="flex items-center gap-3">
            <img src="/images/awc-logo.png" alt="" className="h-12 w-12 rounded-full border border-white/60 sm:h-16 sm:w-16" />
            <span className="font-serif text-3xl font-bold sm:text-4xl">PLCC</span>
            <span className="border-l border-white/60 pl-3 text-xs font-bold uppercase leading-tight sm:text-sm">Promised Land<br />Christian Center</span>
          </div>
          <button type="button" onClick={() => navigate('/')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/40 bg-[#08291d]/80 px-3 text-sm font-bold">
            <ArrowLeft size={16} aria-hidden /> PLCC ONE
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pb-12 pt-7 sm:px-8 lg:px-10">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,32%)]">
          <div className="flex items-start gap-4">
            <div className="rounded-2xl border border-[#f8ceca] bg-[#fde7e4] p-3 text-[#8e231c] sm:p-4"><Mail aria-hidden size={31} /></div>
            <div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Contact Verification Required</h1>
              {!loading && !denied && (!error || people.length > 0) && (
                <p className="mt-2 text-base sm:text-lg"><strong className="text-2xl text-[#866000]">{pending.length}</strong> {pending.length === 1 ? 'account is' : 'accounts are'} waiting to verify an email address or phone number.</p>
              )}
              <p className="mt-2 text-sm text-[#52645a]">Review verified PLCC ONE sign-ups, check submitted profile photos, and admit applicants.</p>
            </div>
          </div>
          {!loading && !denied && (!error || people.length > 0) && (
            <section className="rounded-2xl border border-[#e9eeea] bg-[#f2f4f3] p-5" aria-labelledby="account-summary">
              <h2 id="account-summary" className="flex items-center gap-3 text-xl font-extrabold"><CalendarDays size={23} aria-hidden /> Account Summary</h2>
              <dl className="mt-3 divide-y divide-[#dce4de] border-t border-[#dce4de] text-sm">
                <div className="flex items-center justify-between gap-3 py-2"><dt>Pending verification</dt><dd className="text-2xl font-black">{pending.length}</dd></div>
                <div className="flex items-center justify-between gap-3 pt-3"><dt>Sign-up dates</dt><dd className="text-right font-semibold">{dateRange}</dd></div>
              </dl>
            </section>
          )}
        </div>

        {admitted.length > 0 && (
          <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">Admitted {admitted.join(', ')}</p>
        )}
        {error && <p role="alert" className="mt-5 text-sm font-bold text-red-700">{error}</p>}
        {loading ? (
          <p role="status" className="mt-8 flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" aria-hidden /> Loading new sign-ups…</p>
        ) : denied ? (
          <p className="mt-8 rounded-xl bg-[#f2f4f3] p-5 text-sm">This page is for the Admissions team. Ask a Super Admin for the “Admit new members” right.</p>
        ) : error && people.length === 0 ? (
          <button type="button" onClick={() => void load()} className="mt-4 min-h-11 rounded-lg border border-[#174532] px-4 font-bold">Retry</button>
        ) : people.length === 0 ? (
          <p className="mt-8 rounded-xl bg-[#f2f4f3] p-5 text-sm">Nobody is waiting right now.</p>
        ) : (
          <div className="mt-7 space-y-7" data-testid="admit-list">
            {pending.length > 0 && (
              <section aria-label="Accounts waiting for verification">
                <div id="pending-verification" className="overflow-hidden rounded-xl border border-[#dce4de]">
                  {renderTable(visiblePending)}
                  {duplicatePairs.size > 0 && (
                    <details className="border-t border-amber-100 bg-[#fbf5e7] text-[#684209]">
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3 font-bold">
                        <span className="flex items-center gap-3"><Layers size={20} aria-hidden /> Possible duplicates ({duplicatePairs.size})</span>
                        <span className="rounded-lg border border-amber-600 px-3 py-1.5 text-sm">View details</span>
                      </summary>
                      <ul className="space-y-2 px-5 pb-4 text-sm">
                        {[...duplicatePairs].map(([key, { applicant, duplicate }]) => (
                          <li key={key} data-testid="possible-duplicate">
                            <strong>{applicant.name}</strong>{applicant.contact ? ` (${applicant.contact})` : ''}. {duplicateAdvice({ ...applicant, duplicates: [duplicate] })?.text}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
                <p role="status" className="mt-3 text-sm italic text-[#52645a]">Showing {visiblePending.length} of {pending.length} accounts awaiting verification.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  {pending.length > PREVIEW_SIZE && (
                    <button type="button" aria-expanded={showAll} aria-controls="pending-verification" onClick={() => setShowAll(!showAll)}
                      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0d3a28] px-5 font-bold text-white">
                      <Mail size={19} aria-hidden /> {showAll ? 'Show fewer' : `View full list (${pending.length})`}
                    </button>
                  )}
                  <button type="button" onClick={() => void downloadPdf()} disabled={exportingPdf}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#174532] px-5 font-bold disabled:opacity-60">
                    {exportingPdf ? <Loader2 size={19} className="animate-spin" aria-hidden /> : <FileText size={19} aria-hidden />}
                    {exportingPdf ? 'Preparing PDF…' : 'Download list (PDF)'}
                  </button>
                  <button type="button" onClick={() => downloadPendingCsv(pending)}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#174532] px-5 font-bold">
                    <Download size={19} aria-hidden /> Download list (CSV)
                  </button>
                </div>
                {pdfError && <p role="alert" className="mt-3 text-center text-sm font-bold text-red-700">{pdfError}</p>}
                <aside className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-[#e9f0e8] px-5 py-4">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold"><Info size={22} aria-hidden /> Next Steps</h2>
                  <p className="max-w-3xl text-sm leading-relaxed">Ask applicants to sign in to PLCC ONE with the email or phone number they registered and enter the code they receive. New applicants with a photo or a photo exception can be admitted after verification. A completed profile appears under Ready to Admit.</p>
                </aside>
              </section>
            )}
            {photoReview && <form onSubmit={reviewPhoto} className="space-y-3 rounded-xl border bg-white p-4">
              <h2 className="font-bold">{photoReview.action === 'replace_photo' ? 'Request a replacement photo' : 'Grant a photo exception'} · {photoReview.person.name}</h2>
              <label className="block font-semibold">
                {photoReview.action === 'replace_photo' ? 'Reason shown to applicant' : 'Reason for the exception'}
                <textarea autoFocus required minLength={3} maxLength={300} value={reviewReason}
                  onChange={event => setReviewReason(event.target.value)} className="mt-1 block w-full rounded-lg border bg-white p-2 text-[#16251f]"/>
              </label>
              <button disabled={busyId !== null || reviewReason.trim().length < 3} className="min-h-11 rounded-lg bg-[#0d3a28] px-4 text-white">Save decision</button>
              <button type="button" disabled={busyId !== null} className="ml-2 min-h-11 rounded-lg border px-4" onClick={() => setPhotoReview(undefined)}>Cancel</button>
            </form>}
            {incomplete.length > 0 && <section aria-labelledby="finish-profile">
              <h2 id="finish-profile" className="mb-3 text-xl font-extrabold">Waiting for profile ({incomplete.length})</h2>
              <div className="overflow-hidden rounded-xl border border-[#dce4de]">{renderTable(incomplete, false, true)}</div>
            </section>}
            {verified.length > 0 && (
              <section aria-labelledby="ready-to-admit">
                <h2 id="ready-to-admit" className="mb-3 text-xl font-extrabold">Ready to Admit ({verified.length})</h2>
                <div className="overflow-hidden rounded-xl border border-[#dce4de]">{renderTable(verified, true)}</div>
                <p className="mt-3 text-xs text-[#52645a]">Admission grants the Member role. Staff roles are assigned by a Super Admin.</p>
              </section>
            )}
          </div>
        )}
      </main>
      <div aria-hidden className="h-5 rounded-t-[50%_1rem] border-t-4 border-[#dfad42] bg-[#08291d]" />
    </div>
  );
};

export default AdmitMembersPage;
