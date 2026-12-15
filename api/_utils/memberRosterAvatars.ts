import type { SupabaseClient } from '@supabase/supabase-js';

type WithAvatar = { id: string; avatar_url?: string | null };

function batches(ids: string[]): string[][] {
  const groups: string[][] = [];
  for (let start = 0; start < ids.length; start += 75) groups.push(ids.slice(start, start + 75));
  return groups;
}

function profileAvatar(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    return new URL(value).protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}

/** Directory photos take precedence. Read only from the same account or a verified link. */
export async function enrichMemberRosterAvatars<T extends WithAvatar>(admin: SupabaseClient, members: T[]): Promise<T[]> {
  const missing = members.filter(member => !member.avatar_url?.trim());
  if (!missing.length) return members;

  const memberIds = missing.map(member => member.id);
  const links = (await Promise.all(batches(memberIds).map(ids => admin.from('user_member_links')
    .select('member_id,user_id').eq('status', 'verified').in('member_id', ids))))
    .flatMap(({data}) => data || []);
  const linkedUsers = new Map<string, Set<string>>();
  for (const link of links) {
    const ids = linkedUsers.get(link.member_id) || new Set<string>();
    ids.add(link.user_id);
    linkedUsers.set(link.member_id, ids);
  }

  const ids = [...new Set([...memberIds, ...links.map(link => link.user_id)])];
  const profiles = (await Promise.all(batches(ids).map(batch => admin.from('users').select('id,avatar_url')
    .in('id', batch).not('role', 'in', '(PENDING,GUEST,KIOSK)').not('avatar_url', 'is', null))))
    .flatMap(({data}) => data || []);
  const avatars = new Map(profiles.map(row => [row.id, profileAvatar(row.avatar_url)]));

  return members.map(member => {
    if (member.avatar_url?.trim()) return member;
    const linksForMember = linkedUsers.get(member.id);
    const linkedId = linksForMember?.size === 1 ? linksForMember.values().next().value : undefined;
    // A conflicting verified link needs review before using a profile photo.
    if (linksForMember && !linkedId) return member;
    const avatar = avatars.get(linkedId || member.id);
    return avatar ? {...member, avatar_url: avatar} : member;
  });
}
