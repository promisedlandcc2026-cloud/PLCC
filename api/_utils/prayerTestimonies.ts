/**
 * Prayer testimonies (Dec 2026). SQL: supabase/prayer_testimonies.sql.
 * Tribes reaches this through its /api/testimonies bridge.
 *
 *   GET  resource=prayer-testimony&view=mine      → the member's own prayer requests (+ their testimony)
 *   GET  resource=prayer-testimony&view=public    → approved, shared testimonies
 *   GET  resource=prayer-testimony&view=review    → testimonies waiting for approval (Pastor / Super Admin)
 *   POST resource=prayer-testimony { action: 'answer', id, testimony?, share? }   (own request only)
 *   POST resource=prayer-testimony { action: 'review', id, decision: 'approve' | 'hide' }
 *
 * Testimonies are kept in prayer_testimonies (server only), never on prayer_requests,
 * because the public Prayer Wall reads prayer_requests directly.
 */
import { getSupabaseAdmin, requireAuth } from './auth.js';

export const REVIEW_ROLES = new Set(['SUPER_ADMIN', 'PASTOR']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TESTIMONY_MAX = 1000;

export function cleanTestimony(raw: unknown): string | null {
  const t = String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return t ? t.slice(0, TESTIMONY_MAX) : null;
}

/** First name only on the public list; anonymous requests stay anonymous. */
export function publicName(row: { member_name?: unknown; is_anonymous?: unknown } | null | undefined): string {
  if (!row || row.is_anonymous === true) return 'A PLCC member';
  const first = String(row.member_name || '').trim().split(/\s+/)[0];
  return first || 'A PLCC member';
}

/** The testimony row a member's "answered" tap writes. Sharing needs a testimony and goes to review first. */
export function testimonyRow(input: { testimony?: unknown; share?: unknown }, requestId: string, userId: string, now = new Date()) {
  const testimony = cleanTestimony(input.testimony);
  if (!testimony) return null;
  const share = Boolean(input.share);
  return {
    request_id: requestId,
    user_id: userId,
    testimony,
    share,
    status: share ? 'pending' : null,
    updated_at: now.toISOString(),
    reviewed_by: null,
    reviewed_at: null,
  };
}

const SETUP = 'Testimonies need one setup step in PLCC Canaan (prayer_testimonies.sql).';
function missing(err: any) {
  const m = String(err?.message || '');
  return /prayer_testimonies|answered_/.test(m) && /does not exist|column|schema cache|could not find/i.test(m);
}
function fail(res: any, err: any) {
  console.error('[Testimonies]', err?.message || err);
  return res.status(missing(err) ? 503 : 500).json({ ok: false, error: missing(err) ? SETUP : 'Something went wrong. Please try again.' });
}

export async function handlePrayerTestimonies(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  const supabase = getSupabaseAdmin();
  if (!supabase) return res.status(503).json({ ok: false, error: 'Testimonies are not available right now.' });
  const auth = await requireAuth(req, res, supabase);
  if (!auth?.user) return;
  const userId = String(auth.user.id);
  const role = String(auth.role || '').toUpperCase();
  if (role === 'PENDING' || role === 'GUEST') return res.status(403).json({ ok: false, error: 'Testimonies are for PLCC members.' });
  const canReview = REVIEW_ROLES.has(role);

  if (req.method === 'GET') {
    const view = String(req.query?.view || 'public');
    if (view === 'mine') {
      const [reqs, mine] = await Promise.all([
        supabase
          .from('prayer_requests')
          .select('id, content, category, created_at, status, answered_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(30),
        supabase.from('prayer_testimonies').select('request_id, testimony, share, status').eq('user_id', userId),
      ]);
      if (reqs.error) return fail(res, reqs.error);
      if (mine.error) return fail(res, mine.error);
      const byId = new Map((mine.data || []).map((t: any) => [t.request_id, t]));
      return res.status(200).json({
        ok: true,
        canReview,
        requests: (reqs.data || []).map((r: any) => {
          const t: any = byId.get(r.id);
          return { ...r, testimony: t?.testimony || null, testimony_share: Boolean(t?.share), testimony_status: t?.status || null };
        }),
      });
    }
    if (view === 'public' || view === 'review') {
      if (view === 'review' && !canReview) return res.status(403).json({ ok: false, error: 'Only Pastors and Super Admins review testimonies.' });
      const { data, error } = await supabase
        .from('prayer_testimonies')
        .select('request_id, testimony, updated_at')
        .eq('share', true)
        .eq('status', view === 'public' ? 'approved' : 'pending')
        .order('updated_at', { ascending: view === 'review' })
        .limit(view === 'public' ? 30 : 50);
      if (error) return fail(res, error);
      const ids = (data || []).map((t: any) => t.request_id);
      const { data: reqRows } = ids.length
        ? await supabase.from('prayer_requests').select('id, member_name, is_anonymous, category, content').in('id', ids)
        : { data: [] as any[] };
      const reqById = new Map((reqRows || []).map((r: any) => [r.id, r]));
      if (view === 'public') {
        return res.status(200).json({
          ok: true,
          canReview,
          testimonies: (data || []).map((t: any) => {
            const r: any = reqById.get(t.request_id);
            return { id: t.request_id, name: publicName(r), category: r?.category || null, testimony: t.testimony, at: t.updated_at };
          }),
        });
      }
      return res.status(200).json({
        ok: true,
        testimonies: (data || []).map((t: any) => {
          const r: any = reqById.get(t.request_id);
          return {
            id: t.request_id,
            name: r?.member_name || 'Member',
            anonymous: r?.is_anonymous === true,
            request: r?.content || '',
            testimony: t.testimony,
            at: t.updated_at,
          };
        }),
      });
    }
    return res.status(400).json({ ok: false, error: 'Unknown view.' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const id = String(body.id || '');
  if (!UUID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Unknown prayer request.' });

  if (body.action === 'answer') {
    const { data: row, error } = await supabase.from('prayer_requests').select('id, user_id, answered_at').eq('id', id).maybeSingle();
    if (error) return fail(res, error);
    if (!row || String(row.user_id || '') !== userId) return res.status(404).json({ ok: false, error: 'Prayer request not found.' });
    if (!row.answered_at) {
      const upd = await supabase
        .from('prayer_requests')
        .update({ answered_at: new Date().toISOString(), answered_by: userId })
        .eq('id', id)
        .eq('user_id', userId);
      if (upd.error) return fail(res, upd.error);
    }
    const t = testimonyRow(body, id, userId);
    if (t) {
      const up = await supabase.from('prayer_testimonies').upsert(t, { onConflict: 'request_id' });
      if (up.error) return fail(res, up.error);
    } else {
      await supabase.from('prayer_testimonies').delete().eq('request_id', id).eq('user_id', userId);
    }
    return res.status(200).json({ ok: true, testimonyStatus: t?.status || null });
  }

  if (body.action === 'review') {
    if (!canReview) return res.status(403).json({ ok: false, error: 'Only Pastors and Super Admins review testimonies.' });
    const decision = body.decision === 'approve' ? 'approved' : body.decision === 'hide' ? 'hidden' : null;
    if (!decision) return res.status(400).json({ ok: false, error: 'Choose approve or hide.' });
    const upd = await supabase
      .from('prayer_testimonies')
      .update({ status: decision, reviewed_by: userId, reviewed_at: new Date().toISOString() })
      .eq('request_id', id)
      .eq('share', true);
    if (upd.error) return fail(res, upd.error);
    return res.status(200).json({ ok: true, testimonyStatus: decision });
  }

  return res.status(400).json({ ok: false, error: 'Unknown action.' });
}
