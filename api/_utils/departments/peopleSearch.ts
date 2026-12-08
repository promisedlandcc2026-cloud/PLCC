import { isBlockedRole } from './access.js';

const accountColumns = 'id, name, role';
const memberColumns = 'id, first_name, last_name';
const eligible = (account: { name: string | null; role: string | null }) =>
  !isBlockedRole(account.role) && !/^(guest|kalink|ka-link)[-_ ]/i.test(account.name || '');

export async function searchDepartmentPeople(admin: any, input: string) {
  const term = input.trim();
  if (term.length < 2) return [];
  if (term.includes('@')) {
    if (term.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(term)) return [];
    const { data, error } = await admin.from('users').select(accountColumns)
      .ilike('email', term.replace(/[\\%_]/g, '\\$&')).limit(12);
    if (error) throw error;
    return (data || []).filter(eligible).map((account: { id: string; name: string | null }) => ({
      id: account.id,
      name: account.name || 'Member',
    }));
  }

  const safe = term.slice(0, 100).replace(/[%_\\,()]/g, ' ').trim().replace(/\s+/g, ' ');
  if (safe.length < 2) return [];
  const parts = safe.split(' ');
  const profileQuery = (column: string, name: string) => admin.from('members').select(memberColumns)
    .ilike(column, `%${name}%`);
  const profiles = parts.length === 1
    ? [profileQuery('first_name', safe).limit(40), profileQuery('last_name', safe).limit(40)]
    : [
        profileQuery('first_name', parts[0]).ilike('last_name', `%${parts.at(-1)}%`).limit(40),
        profileQuery('last_name', parts[0]).ilike('first_name', `%${parts.at(-1)}%`).limit(40),
      ];
  const [accounts, ...memberResults] = await Promise.all([
    admin.from('users').select(accountColumns).neq('role', 'PENDING')
      .ilike('name', `%${safe}%`).order('name').limit(40),
    ...profiles,
  ]);
  if (accounts.error) throw accounts.error;
  const people = new Map<string, { id: string; name: string }>();
  for (const account of accounts.data || []) {
    if (account.name && eligible(account)) people.set(account.id, { id: account.id, name: account.name });
  }

  const profileNames = new Map<string, string>();
  for (const result of memberResults) {
    if (result.error) throw result.error;
    for (const member of result.data || []) {
      const name = [member.first_name, member.last_name].filter(Boolean).join(' ');
      if (name) profileNames.set(member.id, name);
    }
  }
  if (profileNames.size) {
    const memberIds = [...profileNames.keys()];
    const { data: links, error: linkError } = await admin.from('user_member_links')
      .select('user_id, member_id').eq('status', 'verified').in('member_id', memberIds);
    if (linkError) throw linkError;
    const accountProfiles = new Map(memberIds.map((id) => [id, id]));
    for (const link of links || []) accountProfiles.set(link.user_id, link.member_id);
    const { data: linked, error } = await admin.from('users').select(accountColumns).in('id', [...accountProfiles.keys()]);
    if (error) throw error;
    for (const account of linked || []) {
      const name = profileNames.get(accountProfiles.get(account.id) || '');
      if (name && eligible(account) && !people.has(account.id)) {
        people.set(account.id, { id: account.id, name });
      }
    }
  }
  return [...people.values()].slice(0, 12);
}
