/**
 * Ka Link member snapshot (Dec 9, 2026).
 *
 * Tap a name in a Ka Link chat room or call → a small card about that person,
 * with "View full profile" for the longer version. Only church-public details
 * are ever returned: name, photo, cover, badge/title, short bio, departments,
 * ministries and the year they joined. Never email, phone, birthday, address,
 * household or children.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { kaLinkBadge } from './kaLinkBadge.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MemberCard = {
  id: string;
  name: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  /** "Apostle", "Pastor", "Super Admin"… (display only). */
  badge: string | null;
  /** Church title such as "Senior Pastor" or "Head of Finance". */
  title: string | null;
  bio: string | null;
  departments: Array<{ name: string; role: string | null }>;
  ministries: string[];
  /** ISO date (yyyy-mm-dd) they joined PLCC, when known. */
  joinedOn: string | null;
  /** True when this is the person asking. */
  isSelf: boolean;
};

const clip = (v: unknown, n: number): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const httpsUrl = (v: unknown): string | null => {
  const s = String(v ?? '').trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) && s.length <= 1000 ? s : null;
};
const isoDay = (v: unknown): string | null => {
  const s = String(v ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

/** Pure: assemble the public card from raw rows (tested). */
export function buildMemberCard(input: {
  viewerId: string;
  user: any | null;
  member: any | null;
  departments: Array<{ name?: unknown; dept_role?: unknown; title?: unknown }>;
  ministries: Array<{ name?: unknown }>;
}): MemberCard | null {
  const { user, member } = input;
  const id = String(user?.id || member?.id || '');
  if (!UUID_RE.test(id)) return null;

  const preferred = clip(member?.preferred_name, 60);
  const memberName = clip([member?.first_name, member?.last_name].filter(Boolean).join(' '), 80);
  const name = clip(user?.name, 80) || (preferred && member?.last_name ? `${preferred} ${clip(member.last_name, 40)}` : '') || memberName || 'PLCC member';

  const rawBadge = kaLinkBadge(user?.role, user?.title, user?.email);
  // 'hidden' means "show no badge" for that account, and the developer badge stays in calls only.
  const badge = rawBadge && rawBadge !== 'hidden' && rawBadge !== 'Mr. Developer' ? rawBadge : null;

  const seenDept = new Set<string>();
  const departments: MemberCard['departments'] = [];
  for (const d of input.departments || []) {
    const dn = clip(d?.name, 60);
    if (!dn || seenDept.has(dn.toLowerCase())) continue;
    seenDept.add(dn.toLowerCase());
    const role = clip(d?.title, 40) || prettyRole(d?.dept_role);
    departments.push({ name: dn, role: role || null });
    if (departments.length >= 8) break;
  }

  const seenMin = new Set<string>();
  const ministries: string[] = [];
  const addMinistry = (v: unknown) => {
    const mn = clip(v, 60);
    if (!mn || seenMin.has(mn.toLowerCase())) return;
    seenMin.add(mn.toLowerCase());
    ministries.push(mn);
  };
  for (const m of input.ministries || []) addMinistry(m?.name);
  // Older profiles keep ministry names as a text array.
  for (const m of Array.isArray(member?.ministries) ? member.ministries : []) addMinistry(m);
  for (const m of Array.isArray(user?.ministries) ? user.ministries : []) addMinistry(m);

  return {
    id,
    name,
    avatarUrl: httpsUrl(user?.avatar_url) || httpsUrl(member?.avatar_url),
    coverUrl: httpsUrl(member?.cover_url),
    badge,
    title: clip(user?.title, 60) || null,
    bio: clip(member?.bio, 500) || null,
    departments,
    ministries: ministries.slice(0, 8),
    joinedOn: isoDay(member?.joined_on) || isoDay(member?.joined_date),
    isSelf: id === input.viewerId,
  };
}

function prettyRole(v: unknown): string {
  const r = clip(v, 30).toLowerCase();
  if (!r || r === 'member') return '';
  if (r === 'head') return 'Head';
  if (r === 'assistant' || r === 'deputy') return 'Assistant head';
  return r.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Load one person's public card. Null when there is no such person. */
export async function loadMemberCard(
  supabase: SupabaseClient,
  viewerId: string,
  userId: string
): Promise<MemberCard | null> {
  if (!UUID_RE.test(userId)) return null;
  const [userRes, memberRes, deptRes, minRes] = await Promise.all([
    supabase.from('users').select('id, name, email, role, title, avatar_url, ministries').eq('id', userId).maybeSingle(),
    supabase
      .from('members')
      .select('id, first_name, last_name, preferred_name, avatar_url, cover_url, bio, ministries, joined_on, joined_date')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('department_members')
      .select('dept_role, title, departments(name, is_active, sort_order)')
      .eq('user_id', userId),
    supabase.from('member_ministries').select('ministries(name)').eq('member_id', userId),
  ]);
  if (!userRes.data && !memberRes.data) return null;
  const departments = ((deptRes.data as any[]) || [])
    .filter((r) => r?.departments && r.departments.is_active !== false)
    .sort((a, b) => Number(a.departments.sort_order ?? 999) - Number(b.departments.sort_order ?? 999))
    .map((r) => ({ name: r.departments.name, dept_role: r.dept_role, title: r.title }));
  const ministries = ((minRes.data as any[]) || []).map((r) => ({ name: r?.ministries?.name }));
  return buildMemberCard({ viewerId, user: userRes.data, member: memberRes.data, departments, ministries });
}
