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
export function isInviteOnlyPrayerChannel(name: unknown): boolean {
  const room = String(name ?? '');
  return !room.startsWith('DM_') && (guestGatheringKey(room) !== null || /intercess/i.test(room));
}

const PRAYER_HOST_ROLES = new Set(['SUPER_ADMIN', 'PASTOR', 'APOSTLE']);
/** Prayer hosting follows the authenticated account's leadership role. */
export function isPrayerInviteHost(role: string | null | undefined): boolean {
  return PRAYER_HOST_ROLES.has(String(role ?? '').trim().toUpperCase());
}
