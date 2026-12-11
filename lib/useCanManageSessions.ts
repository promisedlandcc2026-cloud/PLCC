/**
 * Can this person create / open / close check-in (attendance) sessions?
 * True for staff roles (Admin Staff, Secretaries, First Lady, Pastors, Admins) straight away,
 * and for anyone given the PLCC ONE "Check-in sessions" right once the server confirms it.
 */
import { useEffect, useState } from 'react';
import { useNav } from './NavContext';
import { canPerform } from './permissions';
import { authedFetch } from './authedFetch';
import type { Role } from '../types';

let cached: { userId: string; value: boolean } | null = null;

export function useCanManageSessions(): boolean {
  const { userRole, userId } = useNav();
  const byRole = canPerform(userRole as Role, 'attendance.session.manage');
  const [byRight, setByRight] = useState(() => (cached && cached.userId === userId ? cached.value : false));

  useEffect(() => {
    if (byRole || !userId) return;
    let alive = true;
    authedFetch('/api/vault?resource=community&subResource=my-ka-link-rights')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const value = d?.checkinSessions === true;
        cached = { userId, value };
        if (alive) setByRight(value);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [byRole, userId]);

  return byRole || byRight;
}
