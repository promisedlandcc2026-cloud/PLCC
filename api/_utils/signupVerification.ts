import { admissionPhotoStatus, matchesSignupContact } from '../../lib/admissionPhoto.js';
import { isSignupEmail } from '../../lib/signupEmail.js';

export async function signupEmailProblem(email: string): Promise<string | null> {
  if (!isSignupEmail(email)) return 'Enter a full email address, such as name@example.com.';
  const domain = email.split('@')[1].toLowerCase();
  // Phone formatting helpers can also be loaded by the browser bundle.
  const dnsModule = 'node:dns/promises';
  const { Resolver }: typeof import('node:dns/promises') = await import(/* @vite-ignore */ dnsModule);
  const resolver = new Resolver({ timeout: 1200, tries: 1 });
  try {
    const mx = await resolver.resolveMx(domain);
    if (mx.length) {
      return mx.some(({ exchange }) => exchange && exchange !== '.')
        ? null : 'That email domain does not accept mail. Check the address and try again.';
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === 'ENOTFOUND') return 'That email domain could not be found. Check the address and try again.';
    if (code !== 'ENODATA') return null; // A resolver outage is not proof of a bad address.
  }
  // SMTP permits delivery to an address record when a domain has no MX.
  const results = await Promise.allSettled([resolver.resolve4(domain), resolver.resolve6(domain)]);
  return results.every((result) => result.status === 'rejected' && ['ENOTFOUND', 'ENODATA'].includes(result.reason?.code))
    ? 'That email domain does not accept mail. Check the address and try again.' : null;
}

export async function saveSignupVerification(
  admin: any,
  userId: string,
  method: 'email' | 'phone',
  contact: string
): Promise<void> {
  const { error } = await admin.from('signup_contact_verifications').upsert({
    user_id: userId,
    method,
    contact,
    verified_at: new Date().toISOString(),
  }, { onConflict: 'user_id,method' });
  if (error) throw error;

  await notifyApplicantReady(admin, userId);
}

export async function notifyApplicantReady(admin: any, userId: string): Promise<void> {
  try {
    const { data: applicant, error: lookupError } = await admin.from('users')
      .select('*').eq('id', userId).maybeSingle();
    if (lookupError) throw lookupError;
    if (applicant?.role !== 'PENDING' || /@awc-vault\.local$/i.test(applicant.email || '')
      || /^TEST\s*[—-]|Phase 2\.\d/i.test(applicant.name || '')) return;
    if (!admissionPhotoStatus(applicant).ready) return;
    const {data: proofs,error: proofError} = await admin.from('signup_contact_verifications')
      .select('method,contact').eq('user_id',userId);
    if (proofError || !(proofs || []).some(proof => matchesSignupContact(applicant, proof))) return;

    const { data: recipients, error: recipientsError } = await admin.from('users')
      .select('id').eq('role', 'SUPER_ADMIN');
    if (recipientsError) throw recipientsError;
    const { notifyUser } = await import('./notify.js');
    await Promise.all((recipients || []).map(({ id }: { id: string }) => notifyUser(admin, id, {
      type: 'assignment',
      title: 'New applicant ready to admit',
      body: 'A PLCC ONE applicant is ready for review. Open Admit Members to see their application.',
      link: '/admit-members',
      sourceId: userId,
    })));
  } catch {
    // A notification failure must not undo a successful verification.
    console.warn('[admissions] verification alert could not be prepared');
  }
}
