/**
 * Sender address for every Vault email (Resend).
 * Set VAULT_EMAIL_FROM in Vercel to an address on a domain verified at
 * https://resend.com/domains (e.g. updates@plccone.org).
 * The display name ("Promised Land Christian Center", "PLCC Canaan") is kept per email.
 */
const FALLBACK = 'updates@plccone.org';
/** Personal mailboxes can never be verified in Resend, so sending from one always fails. Ignore them. */
const PERSONAL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|aol|proton|protonmail)\.[a-z.]+$/i;

export function vaultEmailAddress(env: Record<string, string | undefined> = process.env): string {
  for (const value of [env.VAULT_EMAIL_FROM, env.EMAIL_FROM]) {
    const raw = String(value || '').trim();
    const addr = (/<([^<>\s]+@[^<>\s]+)>/.exec(raw)?.[1] || raw).trim();
    if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(addr) && !PERSONAL.test(addr)) return addr;
  }
  return FALLBACK;
}

export function vaultFrom(name = 'Promised Land Christian Center', env?: Record<string, string | undefined>): string {
  return `${name} <${vaultEmailAddress(env)}>`;
}
