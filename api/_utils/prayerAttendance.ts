/**
 * Prayer Attendance report (Dec 2026). SQL: supabase/prayer_attendance_report.sql.
 *
 *   GET  resource=prayer-attendance&view=summary&days=7|30|90
 *   GET  resource=prayer-attendance&view=session&id=<session uuid>      (who was in one call)
 *   GET  resource=prayer-attendance&view=not-joined&days=30             (new members, no call yet)
 *   POST resource=prayer-attendance { action: 'assign', userId, assignedTo|null }
 *   POST resource=prayer-attendance { action: 'contacted', userId, note }
 *   POST resource=prayer-attendance { action: 'reopen', userId }
 *
 * Who may see it: Super Admin, Pastor, Admin, or anyone with the Ka Link Admin right.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdmin, requireAuth } from './auth.js';
import { fetchPlccRights } from './plccRights.js';

export const REPORT_ROLES = new Set(['SUPER_ADMIN', 'PASTOR', 'ADMIN']);
/** People a follow-up can be assigned to. */
export const FOLLOW_UP_ROLES = ['SUPER_ADMIN', 'PASTOR', 'ADMIN', 'MINISTRY_LEADER'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 24 * 60 * 60 * 1000;

export function reportDays(raw: unknown, fallback = 7): number {
  const n = Number(raw);
  return [7, 30, 90].includes(n) ? n : fallback;
}

export function cleanNote(raw: unknown): string | null {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, 500) : null;
}

async function canView(supabase: SupabaseClient, userId: string, role: string): Promise<boolean> {
  if (REPORT_ROLES.has(role)) return true;
  try {
    return (await fetchPlccRights(supabase, userId)).kaLinkModerator;
  } catch {
    return false;
  }
}

const SETUP = 'Prayer Attendance needs one setup step in PLCC Canaan (prayer_attendance_report.sql).';
function missing(err: any): boolean {
  const m = String(err?.message || '');
  return /prayer_attendance/.test(m) && /does not exist|schema cache|could not find/i.test(m);
}
function fail(res: any, err: any, what: string) {
  console.error('[PrayerAttendance]', what, err?.message || err);
  return res.status(missing(err) ? 503 : 500).json({ ok: false, error: missing(err) ? SETUP : `Could not load ${what}. Please try again.` });
}

function q(req: any, key: string): string {
  const v = req.query?.[key];
  return String(Array.isArray(v) ? v[0] : v ?? '').trim();
}

export async function handlePrayerAttendance(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(503).json({ ok: false, error: 'Prayer Attendance is not available right now.' });
  const auth = await requireAuth(req, res, supabase);
  if (!auth?.user) return;
  const userId = String(auth.user.id);
  const role = String(auth.role || '').toUpperCase();
  if (!(await canView(supabase, userId, role))) {
    return res.status(403).json({ ok: false, error: 'Prayer Attendance is for Pastors, Admins and Ka Link Admins.' });
  }

  if (req.method === 'GET') {
    const view = q(req, 'view') || 'summary';
    if (view === 'summary') {
      const days = reportDays(q(req, 'days'));
      const to = new Date();
      const from = new Date(to.getTime() - days * DAY_MS);
      const { data, error } = await supabase.rpc('prayer_attendance_summary', { p_from: from.toISOString(), p_to: to.toISOString() });
      if (error) return fail(res, error, 'the report');
      return res.status(200).json({ ok: true, days, ...(data || {}) });
    }
    if (view === 'session') {
      const id = q(req, 'id');
      if (!UUID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Unknown session.' });
      const { data, error } = await supabase.rpc('prayer_attendance_session_people', { p_session: id });
      if (error) return fail(res, error, 'this session');
      return res.status(200).json({ ok: true, people: data || [] });
    }
    if (view === 'not-joined') {
      const days = reportDays(q(req, 'days'), 30);
      const [people, leaders] = await Promise.all([
        supabase.rpc('prayer_attendance_not_joined', { p_days: days }),
        supabase.from('users').select('id, name').in('role', FOLLOW_UP_ROLES).order('name').limit(300),
      ]);
      if (people.error) return fail(res, people.error, 'new members');
      return res.status(200).json({ ok: true, days, people: people.data || [], leaders: leaders.data || [] });
    }
    return res.status(400).json({ ok: false, error: 'Unknown view.' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const target = String(body.userId || '');
  if (!UUID_RE.test(target)) return res.status(400).json({ ok: false, error: 'Unknown member.' });
  const now = new Date().toISOString();
  let patch: Record<string, unknown>;
  if (body.action === 'assign') {
    const to = body.assignedTo ? String(body.assignedTo) : null;
    if (to && !UUID_RE.test(to)) return res.status(400).json({ ok: false, error: 'Unknown leader.' });
    if (to) {
      const { data: leader } = await supabase.from('users').select('id').eq('id', to).in('role', FOLLOW_UP_ROLES).maybeSingle();
      if (!leader) return res.status(400).json({ ok: false, error: 'Pick a Pastor, Admin or Ministry Leader.' });
    }
    patch = { assigned_to: to, assigned_by: userId };
  } else if (body.action === 'contacted') {
    patch = { contacted_at: now, contacted_by: userId, note: cleanNote(body.note) };
  } else if (body.action === 'reopen') {
    patch = { contacted_at: null, contacted_by: null };
  } else {
    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  }
  const { error } = await supabase
    .from('prayer_attendance_followups')
    .upsert({ user_id: target, ...patch, updated_at: now }, { onConflict: 'user_id' });
  if (error) return fail(res, error, 'the follow-up');
  return res.status(200).json({ ok: true });
}
