/**
 * Dec 3 2026: "Delete member" used to remove only the Members directory row.
 * The sign-in account stayed, so the person could still sign in, still showed in
 * Staff & Roles / Admissions, and their Members row was re-created on the next load.
 * This finds the sign-in linked to a member and removes it too.
 */

const MEMBER_SIDE_ROLES = new Set(['MEMBER', 'PENDING', 'GUEST', 'PARENT', 'YOUTH', 'TEACHER', 'USER', '']);

export type LinkedLogin = { id: string; name: string; email: string; role: string };

/** The sign-in account that belongs to a Members row (same id, a link row, or the same email). */
export async function findLoginForMember(admin: any, memberId: string): Promise<LinkedLogin | null> {
  const pick = (u: any): LinkedLogin | null =>
    u?.id ? { id: String(u.id), name: String(u.name || ''), email: String(u.email || '').toLowerCase(), role: String(u.role || '').toUpperCase() } : null;

  const same = await admin.from('users').select('id, name, email, role').eq('id', memberId).maybeSingle();
  if (same?.data) return pick(same.data);

  const link = await admin.from('user_member_links').select('user_id').eq('member_id', memberId).maybeSingle();
  if (link?.data?.user_id) {
    const viaLink = await admin.from('users').select('id, name, email, role').eq('id', link.data.user_id).maybeSingle();
    if (viaLink?.data) return pick(viaLink.data);
  }

  const member = await admin.from('members').select('email').eq('id', memberId).maybeSingle();
  const email = String(member?.data?.email || '').trim().toLowerCase();
  if (email && !/@awc-vault\.local$/.test(email)) {
    const byEmail = await admin.from('users').select('id, name, email, role').ilike('email', email).limit(2);
    // Only when exactly one account has that email (never guess between two).
    if (Array.isArray(byEmail?.data) && byEmail.data.length === 1) return pick(byEmail.data[0]);
  }
  return null;
}

/** Why this caller may not remove this sign-in, or null when it's allowed. */
export function loginRemovalProblem(login: LinkedLogin, callerId: string, callerRole: string): string | null {
  if (login.id === callerId) return 'You cannot delete your own account here.';
  if (login.role === 'SUPER_ADMIN') return 'Super Admin accounts cannot be deleted here. Change their role in Staff & Roles first.';
  if (!MEMBER_SIDE_ROLES.has(login.role) && String(callerRole).toUpperCase() !== 'SUPER_ADMIN') {
    return 'This person has a staff role. Only a Super Admin can delete staff accounts.';
  }
  return null;
}

/**
 * Remove the sign-in. Tries a real delete; when old records still point at the account,
 * it is closed instead (can't sign in, hidden everywhere, rights and team seats removed).
 */
export async function removeLoginAccount(admin: any, userId: string): Promise<'deleted' | 'closed'> {
  const orphanEmail = `orphaned+${userId.replace(/-/g, '')}@awc-vault.local`;

  // Rights and team seats go either way.
  await admin.from('plcc_rights').delete().eq('user_id', userId).then(() => null, () => null);
  await admin.from('ka_link_team').delete().eq('user_id', userId).then(() => null, () => null);
  await admin.from('user_member_links').delete().eq('user_id', userId).then(() => null, () => null);

  const authDel = await admin.auth.admin.deleteUser(userId).catch((e: any) => ({ error: e }));
  if (!authDel?.error) {
    const rowDel = await admin.from('users').delete().eq('id', userId);
    if (!rowDel?.error) return 'deleted';
  } else {
    // Old records still reference the sign-in: lock it so it can never be used again.
    await admin.auth.admin
      .updateUserById(userId, { email: orphanEmail, ban_duration: '876000h', user_metadata: { removed: true } })
      .catch(() => null);
  }
  // Keep the row for history, but make it unusable and invisible (orphaned+ emails are skipped everywhere).
  const { error } = await admin
    .from('users')
    .update({ name: 'Removed member', email: orphanEmail, phone: null, role: 'PENDING' })
    .eq('id', userId);
  if (error) throw error;
  return 'closed';
}
