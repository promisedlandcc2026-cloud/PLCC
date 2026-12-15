import { vaultFrom } from '../emailFrom.js';
import { isPhonePlaceholderEmail } from '../authPhone.js';
import { OFFICE_LINK } from './website.js';

export async function sendPastoralAppointmentEmails(admin: any) {
  const key = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY;
  if (!key) return;
  const { data, error } = await admin.rpc('pastoral_pending_emails', {p_request:null});
  if (error) throw new Error(error.message);
  const deadline = Date.now() + 16_000;
  for (const row of data || []) {
    if (Date.now() > deadline) break;
    if (typeof row.email !== 'string' || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(row.email) || isPhonePlaceholderEmail(row.email)) {
      await admin.rpc('pastoral_mark_email_sent', {p_id:row.id});
      continue;
    }
    const subject = row.event_kind === 'reminder' ? 'Pastor’s Office appointment reminder' : 'Pastor’s Office appointment update';
    try {
      // The installed Resend SDK does not expose the idempotency header.
      const sent = await fetch('https://api.resend.com/emails', {
        method:'POST',
        signal:AbortSignal.timeout(4_000),
        headers:{
          Authorization:`Bearer ${key}`,
          'Content-Type':'application/json',
          'Idempotency-Key':`pastoral-appointment/${row.id}`,
        },
        body:JSON.stringify({
          from:vaultFrom('PLCC Pastor’s Office'), to:row.email, subject,
          text:`${subject}. Sign in to Canaan to view your appointment details.

${OFFICE_LINK}?view=requests`,
        }),
      });
      if (!sent.ok) throw new Error(`Email provider returned HTTP ${sent.status}`);
      const marked = await admin.rpc('pastoral_mark_email_sent', {p_id:row.id});
      if (marked.error) throw new Error(marked.error.message);
    } catch (err) {
      console.error('[PastorsOffice] appointment email delivery failed:', err instanceof Error ? err.message : 'Unknown error');
    }
  }
}
