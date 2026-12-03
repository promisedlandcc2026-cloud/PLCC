/**
 * PLCC ONE Admissions (Dec 3 2026): spot people who signed up more than once
 * (typo email, email + phone, name written the other way round).
 * Pure helpers so the server and tests share them.
 */
export type DupAccount = { id: string; name: string; email: string; phone: string; role: string };
export type DupMatch = { id: string; name: string; contact: string; status: 'member' | 'waiting'; verified: boolean; reason: 'name' | 'email' | 'phone' };

const PHONE_EMAIL = /@phone\.awcvault\.invalid$/i;

/** "NANJIIBWA John" and "John Nanjiibwa" give the same key. Emojis/punctuation ignored. */
export function nameKey(name: string): string {
  const parts = String(name || '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((p) => p.length >= 2);
  return parts.length >= 2 ? parts.sort().join(' ') : '';
}

export function phoneKey(phone: string, email = ''): string {
  const fromEmail = PHONE_EMAIL.test(email) ? email.split('@')[0] : '';
  const digits = String(phone || fromEmail || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : '';
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Same mailbox provider and a 1–2 letter typo in the name part (nanjjibwajohn vs nanjiibwajohn). */
export function similarEmail(a: string, b: string): boolean {
  const [la, da] = String(a || '').toLowerCase().split('@');
  const [lb, db] = String(b || '').toLowerCase().split('@');
  if (!la || !lb || !da || da !== db || PHONE_EMAIL.test(a) || PHONE_EMAIL.test(b)) return false;
  if (la === lb) return true;
  if (Math.min(la.length, lb.length) < 6) return false;
  return editDistance(la, lb, 2) <= 2;
}

export function contactOf(u: DupAccount): string {
  return PHONE_EMAIL.test(u.email) ? (u.phone || '+' + u.email.split('@')[0]) : u.email || u.phone || '';
}

/** Other accounts that look like the same person as `who`. Members first, then verified. */
export function findDuplicates(
  who: DupAccount,
  everyone: DupAccount[],
  isVerified: (id: string) => boolean,
): DupMatch[] {
  const nk = nameKey(who.name);
  const pk = phoneKey(who.phone, who.email);
  const out: DupMatch[] = [];
  for (const other of everyone) {
    if (other.id === who.id) continue;
    const role = String(other.role || '').toUpperCase();
    let reason: DupMatch['reason'] | null = null;
    if (pk && pk === phoneKey(other.phone, other.email)) reason = 'phone';
    else if (similarEmail(who.email, other.email)) reason = 'email';
    else if (nk && nk === nameKey(other.name)) reason = 'name';
    if (!reason) continue;
    const waiting = role === 'PENDING';
    out.push({
      id: other.id,
      name: String(other.name || '').trim() || 'Unnamed',
      contact: contactOf(other),
      status: waiting ? 'waiting' : 'member',
      verified: waiting ? isVerified(other.id) : true,
      reason,
    });
  }
  return out
    .sort((a, b) => Number(b.status === 'member') - Number(a.status === 'member') || Number(b.verified) - Number(a.verified))
    .slice(0, 3);
}
