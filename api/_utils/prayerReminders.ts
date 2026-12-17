/**
 * Prayer reminders for PLCC Ka Link (Dec 2026). Tables: supabase/prayer_reminders.sql.
 *
 * Reached through the push resource (Ka Link forwards these via its /api/push bridge):
 *   GET  resource=push&action=reminders   → { schedule, prefs, canEdit }
 *   POST resource=push&action=reminders   { prefs: [{ key, minutes }] }   (member's own choices)
 *   POST resource=push&action=schedule    { items: [{ key, name?, weekdays, time, active }] }
 *        (Super Admin, Pastor, or a Ka Link Admin — PLCC right "ka_link_moderator")
 *
 * The cron (/api/warm?task=prayer-reminders, every 5 minutes) calls runPrayerReminders(),
 * which pushes "Morning Glory starts in 10 minutes" to phones with the 'gathering' topic.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchPlccRights } from './plccRights.js';
import { pushToUsers, type PushMessage } from './pushAlerts.js';

export const GATHERING_KEYS = ['morning-glory', 'lunch-hour', 'midnight-watch', 'upper-room', 'intercessors'] as const;
export type GatheringKey = (typeof GATHERING_KEYS)[number];
export const REMINDER_MINUTES = [5, 10, 15] as const;

export type ScheduleItem = { key: GatheringKey; name: string; weekdays: number[]; time: string; active: boolean };
export type ReminderPref = { key: GatheringKey; minutes: number };

const EDIT_ROLES = new Set(['SUPER_ADMIN', 'PASTOR']);

function isKey(v: unknown): v is GatheringKey {
  return (GATHERING_KEYS as readonly string[]).includes(String(v));
}

/** A member's reminder choices: known gatherings only, 5/10/15 minutes, one per gathering. */
export function cleanPrefs(raw: unknown): ReminderPref[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<GatheringKey, number>();
  for (const item of raw.slice(0, 20)) {
    const key = item?.key;
    const minutes = Number(item?.minutes);
    if (isKey(key) && (REMINDER_MINUTES as readonly number[]).includes(minutes)) out.set(key, minutes);
  }
  return [...out].map(([key, minutes]) => ({ key, minutes }));
}

/** "HH:MM" 24-hour, or null. */
export function cleanTime(raw: unknown): string | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(raw ?? '').trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/** One gathering's schedule from an admin, or null when it isn't valid. */
export function cleanScheduleItem(raw: any): ScheduleItem | null {
  if (!raw || !isKey(raw.key)) return null;
  const time = cleanTime(raw.time);
  if (!time) return null;
  const weekdays = Array.isArray(raw.weekdays)
    ? [...new Set(raw.weekdays.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() as number[]
    : [];
  if (!weekdays.length) return null;
  const name = String(raw.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return { key: raw.key, name, weekdays, time, active: Boolean(raw.active) };
}

/** The phone alert text. */
export function reminderMessage(row: { gathering_key: string; name: string; starts_at: string }, now: Date): PushMessage {
  const startsAt = new Date(row.starts_at);
  const mins = Math.max(1, Math.round((startsAt.getTime() - now.getTime()) / 60000));
  return {
    title: `${row.name} starts in ${mins} minute${mins === 1 ? '' : 's'}`,
    body: 'Tap to join the prayer in Ka Link.',
    url: '/community/chat',
    tag: `gathering-${row.gathering_key}-${startsAt.toISOString().slice(0, 16)}`,
  };
}

function rowToItem(r: any): ScheduleItem {
  return {
    key: r.gathering_key,
    name: r.name,
    weekdays: Array.isArray(r.weekdays) ? r.weekdays.map(Number) : [],
    time: String(r.start_time || '').slice(0, 5),
    active: Boolean(r.active),
  };
}

async function canEditSchedule(supabase: SupabaseClient, userId: string, role: string): Promise<boolean> {
  if (EDIT_ROLES.has(role)) return true;
  try {
    return (await fetchPlccRights(supabase, userId)).kaLinkModerator;
  } catch {
    return false;
  }
}

const MISSING = 'Prayer reminders need one setup step in PLCC Canaan (prayer_reminders.sql).';

function tableMissing(err: any): boolean {
  return /prayer_(schedule|reminder)/.test(String(err?.message || '')) && /does not exist|schema cache/i.test(String(err?.message || ''));
}

async function readState(supabase: SupabaseClient, userId: string) {
  const [sched, prefs] = await Promise.all([
    supabase.from('prayer_schedule').select('gathering_key, name, weekdays, start_time, active'),
    supabase.from('prayer_reminder_prefs').select('gathering_key, minutes_before').eq('user_id', userId),
  ]);
  if (sched.error || prefs.error) return { error: sched.error || prefs.error };
  const order = (k: string) => GATHERING_KEYS.indexOf(k as GatheringKey);
  return {
    schedule: (sched.data || []).map(rowToItem).sort((a, b) => order(a.key) - order(b.key)),
    prefs: (prefs.data || []).map((r: any) => ({ key: r.gathering_key, minutes: Number(r.minutes_before) })),
  };
}

/** Handles action=reminders / action=schedule for the push resource. */
export async function handlePrayerReminders(
  req: any,
  res: any,
  supabase: SupabaseClient,
  userId: string,
  role: string,
  action: 'reminders' | 'schedule'
) {
  const method = String(req.method || 'GET').toUpperCase();
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const canEdit = await canEditSchedule(supabase, userId, role);

  if (method === 'POST' && action === 'reminders') {
    const prefs = cleanPrefs(body.prefs);
    const del = await supabase.from('prayer_reminder_prefs').delete().eq('user_id', userId);
    if (del.error) {
      console.error('[PrayerReminders] save failed:', del.error.message);
      return res.status(tableMissing(del.error) ? 503 : 500).json({ ok: false, error: tableMissing(del.error) ? MISSING : 'Could not save your reminders. Please try again.' });
    }
    if (prefs.length) {
      const ins = await supabase.from('prayer_reminder_prefs').insert(
        prefs.map((p) => ({ user_id: userId, gathering_key: p.key, minutes_before: p.minutes }))
      );
      if (ins.error) {
        console.error('[PrayerReminders] save failed:', ins.error.message);
        return res.status(500).json({ ok: false, error: 'Could not save your reminders. Please try again.' });
      }
    }
  } else if (method === 'POST' && action === 'schedule') {
    if (!canEdit) return res.status(403).json({ ok: false, error: 'Only Ka Link Admins can change prayer times.' });
    const items = Array.isArray(body.items) ? body.items.slice(0, GATHERING_KEYS.length).map(cleanScheduleItem) : [];
    if (!items.length || items.some((i: ScheduleItem | null) => !i)) {
      return res.status(400).json({ ok: false, error: 'Check the times and pick at least one day for each prayer.' });
    }
    for (const item of items as ScheduleItem[]) {
      const patch: Record<string, unknown> = {
        weekdays: item.weekdays,
        start_time: item.time,
        active: item.active,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      };
      if (item.name) patch.name = item.name;
      const { error } = await supabase.from('prayer_schedule').update(patch).eq('gathering_key', item.key);
      if (error) {
        console.error('[PrayerReminders] schedule save failed:', error.message);
        return res.status(tableMissing(error) ? 503 : 500).json({ ok: false, error: tableMissing(error) ? MISSING : 'Could not save the prayer times. Please try again.' });
      }
    }
  } else if (method !== 'GET') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  const state = await readState(supabase, userId);
  if ('error' in state && state.error) {
    console.error('[PrayerReminders] read failed:', state.error.message);
    return res.status(tableMissing(state.error) ? 503 : 500).json({ ok: false, error: tableMissing(state.error) ? MISSING : 'Prayer reminders are not available right now.' });
  }
  return res.status(200).json({ ok: true, ...state, canEdit });
}

/** Cron: send every reminder that is due now. Never throws. */
export async function runPrayerReminders(supabase: SupabaseClient, now = new Date()) {
  const { data, error } = await supabase.rpc('prayer_reminders_claim', { p_now: now.toISOString() });
  if (error) {
    console.error('[PrayerReminders] claim failed:', error.message);
    return { ok: false, due: 0, sent: 0 };
  }
  const rows = (data || []) as Array<{ user_id: string; gathering_key: string; name: string; starts_at: string }>;
  // One alert per gathering start, sent to everyone due for it.
  const groups = new Map<string, { row: (typeof rows)[number]; users: string[] }>();
  for (const r of rows) {
    const k = `${r.gathering_key}|${r.starts_at}`;
    const g = groups.get(k) || { row: r, users: [] };
    g.users.push(r.user_id);
    groups.set(k, g);
  }
  let sent = 0;
  for (const g of groups.values()) {
    sent += (await pushToUsers(supabase, g.users, 'gathering', reminderMessage(g.row, now))).sent;
  }
  return { ok: true, due: rows.length, sent };
}
