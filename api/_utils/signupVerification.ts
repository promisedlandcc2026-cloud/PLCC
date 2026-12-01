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
}
