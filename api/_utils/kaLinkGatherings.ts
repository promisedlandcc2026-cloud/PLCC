/** Prayer gatherings guests may join (Ka Link's Prayer tab names; not Intercessors). */
export const GUEST_GATHERINGS: Array<{ key: string; names: string[] }> = [
  { key: 'morning-glory', names: ['morning glory'] },
  { key: 'lunch-hour', names: ['lunch hour', 'lunch hour prayer', 'lunchtime prayer'] },
  { key: 'midnight-watch', names: ['midnight watch', 'midnight prayer'] },
  { key: 'upper-room', names: ['upper room', 'the upper room'] },
];

export function guestGatheringKey(roomName: unknown): string | null {
  const n = String(roomName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return GUEST_GATHERINGS.find((g) => g.names.includes(n))?.key ?? null;
}


/** The built-in Prayer tab channels use invitations, including Intercessors. */
export function isIntercessorsRoom(name: unknown): boolean {
  const normalized = String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return /^(?:the )?intercessors?(?: prayer)?(?: room| channel)?$/.test(normalized);
}

export function isInviteOnlyPrayerChannel(name: unknown): boolean {
  const room = String(name ?? '');
  return !room.startsWith('DM_') && (guestGatheringKey(room) !== null || /intercess/i.test(room));
}

const PRAYER_HOST_ROLES = new Set(['SUPER_ADMIN', 'PASTOR', 'APOSTLE']);
/** Leadership roles and explicitly designated accounts can host prayer gatherings. */
export function isPrayerInviteHost(role: string | null | undefined, userId: string): boolean {
  if (PRAYER_HOST_ROLES.has(String(role ?? '').trim().toUpperCase())) return true;
  const id = userId.trim().toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return false;
  return (process.env.KA_LINK_PRAYER_INVITER_IDS || '').split(',')
    .some((configuredId) => configuredId.trim().toLowerCase() === id);
}
