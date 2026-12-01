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

/** Exact Auth user IDs keep link creation independent of general staff roles. */
export function isPrayerInviteHost(userId: string): boolean {
  const ids = new Set((process.env.KA_LINK_PRAYER_INVITER_IDS || '')
    .split(',').map((id) => id.trim().toLowerCase()).filter(Boolean));
  return ids.size === 4 &&
    [...ids].every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) &&
    ids.has(userId.toLowerCase());
}
