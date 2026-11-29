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
