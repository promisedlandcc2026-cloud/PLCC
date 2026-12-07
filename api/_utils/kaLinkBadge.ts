/**
 * The badge shown next to someone's name in a Ka Link call (Nov 27, 2026).
 * Account overrides take priority. Otherwise a title wins (Apostle, Bishop, Pastor), a Super Admin shows "Super Admin"
 * and the PASTOR role shows "Pastor". Everyone else gets no badge here — moderators
 * still show "Mod" from plcc.role. Display only: permissions never depend on it.
 */
export type KaLinkBadge = 'Apostle' | 'Bishop' | 'Pastor' | 'Super Admin' | 'Mr. Developer' | 'hidden';

export function kaLinkBadge(
  role: string | null | undefined,
  title: string | null | undefined,
  email?: string | null,
): KaLinkBadge | null {
  const r = String(role || '').toUpperCase();
  const accountEmail = email?.trim().toLowerCase();
  if (r === 'SUPER_ADMIN' && accountEmail === 'jerlessm@gmail.com') return 'Mr. Developer';
  if (r === 'SUPER_ADMIN' && accountEmail === 'ksheevon@gmail.com') return 'hidden';

  const t = String(title || '').trim().toLowerCase();
  if (/\bapostle\b/.test(t)) return 'Apostle';
  if (/\bbishop\b/.test(t)) return 'Bishop';
  if (/\bpastor\b|^(ps|pr)\.?(\s|$)/.test(t)) return 'Pastor';
  if (r === 'SUPER_ADMIN') return 'Super Admin';
  if (r === 'PASTOR') return 'Pastor';
  return null;
}
