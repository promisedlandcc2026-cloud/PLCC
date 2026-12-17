/**
 * Prayer Attendance report helpers (no imports, so tests can load it directly).
 * Times are shown in Uganda time (East Africa Time, UTC+3).
 */

export type HeatCell = { dow: number; hour: number; avg: number; sessions: number };
export type TrendRow = { week: string; room: string; attendees: number; sessions: number };

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dayName(dow: number): string {
  return DAY[dow] || '';
}

/** 5 → "5 AM", 0 → "12 AM", 13 → "1 PM". */
export function hourLabel(h: number): string {
  return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Thu 17 Dec, 5:02 AM" in Uganda time. */
export function eatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${DAY[d.getUTCDay()]} ${d.getUTCDate()} ${mon}, ${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Busiest slots first (by average people per call). */
export function busiestSlots(cells: HeatCell[], limit = 5): HeatCell[] {
  return [...cells].sort((a, b) => b.avg - a.avg || b.sessions - a.sessions).slice(0, limit);
}

/** Hours that had any call, in order — the heatmap's columns. */
export function heatHours(cells: HeatCell[]): number[] {
  return [...new Set(cells.map((c) => c.hour))].sort((a, b) => a - b);
}

/** 0–4 shade for a heatmap cell relative to the busiest one. */
export function heatLevel(avg: number, max: number): number {
  if (!avg || !max) return 0;
  return Math.max(1, Math.min(4, Math.ceil((avg / max) * 4)));
}

/** Trend rows → { weeks, rooms: [{ room, values per week }] } for small bar charts. */
export function trendSeries(rows: TrendRow[]): { weeks: string[]; rooms: Array<{ room: string; values: number[] }> } {
  const weeks = [...new Set(rows.map((r) => r.week))].sort();
  const rooms = [...new Set(rows.map((r) => r.room))];
  return {
    weeks,
    rooms: rooms.map((room) => ({
      room,
      values: weeks.map((w) => rows.find((r) => r.room === room && r.week === w)?.attendees || 0),
    })),
  };
}

/** CSV text with quoting; numbers stay plain. */
export function toCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\n');
}
