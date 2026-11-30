import type { SupabaseClient } from '@supabase/supabase-js';
import { sanitizeAvatarUrl } from './cardResolverLogic.js';
import { enrichMessagesWithAvatars } from './communityChatSecurity.js';

export async function loadKaLinkProfileAvatars(supabase: SupabaseClient, identities: string[]) {
  const userIds = [...new Set(identities)];
  if (!userIds.length) return [];

  // My Profile reads from the verified member record before the account photo.
  // The two records can have different IDs and different email addresses.
  const { data: links } = await supabase.from('user_member_links')
    .select('user_id, member_id').in('user_id', userIds).eq('status', 'verified');
  const memberIds = [...new Set((links ?? []).map((link) => link.member_id))];
  const byUser = new Map<string, string>();
  if (memberIds.length) {
    const { data: members } = await supabase.from('members')
      .select('id, avatar_url').in('id', memberIds);
    const byMember = new Map((members ?? []).map((member) => [member.id, sanitizeAvatarUrl(member.avatar_url)]));
    for (const link of links ?? []) {
      const url = byMember.get(link.member_id);
      if (url) byUser.set(link.user_id, url);
    }
  }
  const remaining = userIds.filter((id) => !byUser.has(id));
  const profiles = await enrichMessagesWithAvatars(supabase, remaining.map((user_id) => ({ user_id })));
  for (const profile of profiles) {
    const url = sanitizeAvatarUrl(profile.avatar_url);
    if (url) byUser.set(profile.user_id, url);
  }
  return [...byUser].map(([identity, url]) => ({ identity, url }));
}
