/**
 * Pop-up announcements (Dec 11 2026) — /api/vault?resource=popups
 *
 * Leaders publish without going through the developer:
 *   - church leadership (Pastors, Apostle, Admins, Admin Staff, Secretaries, First Lady) and the
 *     Administration department → the whole church, on any app incl. the public website;
 *   - a department's Head / Assistant Head → that department's members.
 *
 * Public (CORS-open, Bearer sign-in optional — Ka Link, Tribes and the website call it too):
 *   GET  ?platform=canaan|kalink|tribes|website          → live pop-ups this viewer hasn't answered
 *   POST action=answer {id, answer, form?, source}        → acknowledged | declined | registered
 * Leaders (signed in):
 *   GET  action=manage                                     → what I can publish + my announcements
 *   GET  action=responses&id=                              → answers / volunteer sign-ups
 *   POST action=create | update {id} | end {id}
 *
 * Volunteer sign-ups are forwarded to whoever posted it and to Church Administration
 * (in-app notification + email to the church inbox). After ends_at nothing shows and nothing
 * more is accepted.
 */
import { getSupabaseAdmin, verifyAuth } from './auth.js';
import { vaultFrom } from './emailFrom.js';
import { canaanOrigin } from './plccOrigins.js';
import {
  CHURCH_WIDE_ROLES,
  canPublishTo,
  cleanPopupInput,
  cleanVolunteerForm,
  formatChurchTime,
  cleanTranslations,
  popupForViewer,
  popupLive,
  type PopupInput,
} from '../../lib/popupAnnouncements.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BASE_COLS = 'id, title, body, signature, audience_department_id, platforms, starts_at, ends_at, must_answer, volunteer_form, created_by, created_at, ended_at';
/**
 * Columns added by later updates: translations (Luganda / Kiswahili) and rsvp_event_id (link to an
 * RSVP event). Until the SQL for one has run, read and write without it.
 */
const optionalCols: Record<'translations' | 'rsvp_event_id' | 'button_label' | 'link_url', boolean> = {
  translations: true, rsvp_event_id: true, button_label: true, link_url: true,
};
let hasTranslationsColumn = true;
const cols = () => [BASE_COLS, ...Object.entries(optionalCols).filter(([, on]) => on).map(([c]) => c)].join(', ');
/** If an error is about a missing optional column, turn it off and say so. */
function dropMissingColumn(error: any): boolean {
  const msg = String(error?.message || error?.code || '').toLowerCase();
  if (!msg.includes('42703') && !msg.includes('column')) return false;
  let dropped = false;
  for (const c of Object.keys(optionalCols) as (keyof typeof optionalCols)[]) {
    if (optionalCols[c] && msg.includes(c)) {
      optionalCols[c] = false;
      dropped = true;
    }
  }
  if (!dropped && msg.includes('42703')) {
    for (const c of Object.keys(optionalCols) as (keyof typeof optionalCols)[]) optionalCols[c] = false;
    dropped = true;
  }
  hasTranslationsColumn = optionalCols.translations;
  return dropped;
}
const missingTranslations = (error: any) => dropMissingColumn(error);
/** Run a select; if an optional column isn't there yet, remember that and try again without it. */
async function withCols<T>(run: (c: string) => PromiseLike<{ data: T; error: any }>): Promise<{ data: T; error: any }> {
  let result = await run(cols());
  for (let i = 0; i < 2 && result.error && dropMissingColumn(result.error); i++) result = await run(cols());
  return result;
}
const SETUP_MSG = 'Pop-up announcements need a one-time database update (supabase/migrations/popup_announcements.sql).';

const isMissing = (error: any) => {
  const msg = String(error?.message || error?.code || '').toLowerCase();
  return msg.includes('popup_announcement') || msg.includes('42p01') || msg.includes('does not exist');
};

function bodyOf(req: any): any {
  if (req.body && typeof req.body === 'object') return req.body;
  try {
    return JSON.parse(String(req.body || '{}'));
  } catch {
    return {};
  }
}

type Viewer = {
  userId: string | null;
  role: string | null;
  name: string;
  phone: string;
  email: string;
  departmentIds: string[];
  leads: string[];
  inAdministration: boolean;
};

async function loadViewer(supabase: any, auth: { user: any; role: string | null }): Promise<Viewer> {
  const userId = auth.user?.id ? String(auth.user.id) : null;
  const base: Viewer = {
    userId,
    role: auth.role,
    name: String(auth.user?.name || ''),
    phone: String(auth.user?.phone || ''),
    email: auth.user?.email && !String(auth.user.email).endsWith('.local') ? String(auth.user.email) : '',
    departmentIds: [],
    leads: [],
    inAdministration: false,
  };
  if (!userId) return base;
  const { data } = await supabase.from('department_members')
    .select('department_id, dept_role, departments!inner(slug, is_active)')
    .eq('user_id', userId).eq('departments.is_active', true);
  for (const row of data || []) {
    base.departmentIds.push(String(row.department_id));
    if (row.dept_role === 'HEAD' || row.dept_role === 'ASSISTANT_HEAD') base.leads.push(String(row.department_id));
    if (String((row as any).departments?.slug || '') === 'administration') base.inAdministration = true;
  }
  return base;
}

const churchWide = (v: Viewer) => CHURCH_WIDE_ROLES.has(String(v.role || '').toUpperCase()) || v.inAdministration;
const canManage = (v: Viewer, p: any) =>
  Boolean(v.userId) && (churchWide(v) || p.created_by === v.userId || (p.audience_department_id && v.leads.includes(String(p.audience_department_id))));

async function administrationIds(supabase: any): Promise<string[]> {
  const ids = new Set<string>();
  const { data: dept } = await supabase.from('departments').select('id').eq('slug', 'administration').maybeSingle();
  if (dept?.id) {
    const { data } = await supabase.from('department_members').select('user_id').eq('department_id', dept.id);
    for (const m of data || []) if (m.user_id) ids.add(String(m.user_id));
  }
  const { data: admins } = await supabase.from('users').select('id').in('role', ['SUPER_ADMIN', 'ADMIN', 'ADMIN_STAFF']);
  for (const u of admins || []) if (u.id) ids.add(String(u.id));
  return [...ids];
}

async function forwardSignup(supabase: any, popup: any, form: any, source: string) {
  const summary = `${form.name} · ${form.phone} · ${form.departments.join(', ')}`;
  try {
    const ids = new Set(await administrationIds(supabase));
    if (popup.created_by) ids.add(String(popup.created_by));
    const rows = [...ids].filter((id) => UUID.test(id)).map((user_id) => ({
      user_id,
      type: 'announcement',
      title: `Volunteer: ${popup.title}`.slice(0, 200),
      body: summary.slice(0, 500),
      link: `/departments/pop-ups?id=${popup.id}`,
    }));
    if (rows.length) await supabase.from('user_notifications').insert(rows);
  } catch (e) {
    console.warn('[popups] notify failed', (e as any)?.message || e);
  }
  try {
    const { getResend } = await import('./deps.js');
    const resend = await getResend();
    if (resend) {
      await resend.emails.send({
        from: vaultFrom('PLCC Church Administration'),
        to: process.env.CHURCH_ADMIN_EMAIL || process.env.CONTACT_INBOX_EMAIL || 'promisedlandcc2026@gmail.com',
        ...(form.email ? { reply_to: form.email } : {}),
        subject: `Volunteer sign-up: ${popup.title}`.slice(0, 180),
        text: [
          `New volunteer for: ${popup.title}`,
          '',
          `Name: ${form.name}`,
          `Phone: ${form.phone}`,
          form.email ? `Email: ${form.email}` : '',
          `Departments: ${form.departments.join(', ')}`,
          form.availability ? `Availability: ${form.availability}` : '',
          form.notes ? `Notes: ${form.notes}` : '',
          `Sent from: ${source}`,
          '',
          'See every sign-up in PLCC Canaan → Pop-up announcements.',
        ].filter((l) => l !== '').join('\n'),
      });
    }
  } catch (e) {
    console.warn('[popups] email failed', (e as any)?.message || e);
  }
}

function toRow(input: PopupInput) {
  return {
    title: input.title,
    body: input.body,
    signature: input.signature || null,
    audience_department_id: input.audience.kind === 'department' ? input.audience.departmentId : null,
    platforms: input.platforms,
    starts_at: input.startsAt,
    ends_at: input.endsAt,
    must_answer: input.mustAnswer,
    volunteer_form: input.volunteerForm,
    ...(optionalCols.translations ? { translations: input.translations } : {}),
    ...(optionalCols.rsvp_event_id ? { rsvp_event_id: input.rsvpEventId } : {}),
    ...(optionalCols.button_label ? { button_label: input.buttonLabel || null } : {}),
    ...(optionalCols.link_url ? { link_url: input.linkUrl } : {}),
  };
}

/** Optional "Translate for me": Google Translate, only when GOOGLE_TRANSLATE_API_KEY is set on Canaan. */
const translateKey = () => String(process.env.GOOGLE_TRANSLATE_API_KEY || '').trim();
async function machineTranslate(texts: string[], target: 'lg' | 'sw'): Promise<string[]> {
  const res = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(translateKey())}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: texts, source: 'en', target, format: 'text' }),
  });
  const data: any = await res.json().catch(() => null);
  const out = data?.data?.translations;
  if (!res.ok || !Array.isArray(out)) throw new Error('translate_failed');
  return out.map((t: any) => String(t?.translatedText || ''));
}

/** Test hooks (scripts/popup-announcements-smoke.mjs): an in-memory database and sign-in. */
let testDb: any = null;
let testAuth: ((token: string) => { user: any; role: string | null }) | null = null;
export const __testing = {
  useDb(db: any, auth: (token: string) => { user: any; role: string | null }) {
    testDb = db;
    testAuth = auth;
  },
};

export async function handlePopupAnnouncements(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const supabase = (testDb || getSupabaseAdmin()) as any;
  if (!supabase) return res.status(200).json({ ok: true, popups: [] });
  const body = req.method === 'POST' ? bodyOf(req) : {};
  const action = String(req.query?.action || body.action || '');
  const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '');
  const auth = !token
    ? { user: null, role: null }
    : testAuth
      ? testAuth(token)
      : await verifyAuth(req, supabase).catch(() => ({ user: null, role: null }));
  const viewer = await loadViewer(supabase, auth as any);

  try {
    // ── Public: what should pop up for me here? ──
    if (req.method === 'GET' && !action) {
      const platform = String(req.query?.platform || '').toLowerCase();
      const nowIso = new Date().toISOString();
      const { data, error } = await withCols<any[]>((c) => supabase.from('popup_announcements').select(c)
        .is('ended_at', null).lte('starts_at', nowIso).gt('ends_at', nowIso).order('starts_at').limit(20));
      if (error) {
        if (isMissing(error)) return res.status(200).json({ ok: true, popups: [] });
        throw error;
      }
      let rows = (data || []).filter((p: any) => popupForViewer(p, { signedIn: Boolean(viewer.userId), departmentIds: viewer.departmentIds, platform }));
      if (viewer.userId && rows.length) {
        const { data: answered } = await supabase.from('popup_announcement_responses').select('announcement_id')
          .eq('user_id', viewer.userId).in('announcement_id', rows.map((p: any) => p.id));
        const done = new Set((answered || []).map((r: any) => String(r.announcement_id)));
        rows = rows.filter((p: any) => !done.has(String(p.id)));
      }
      // Announcements linked to an RSVP event send people to its sign-up page (while it's open).
      const rsvpIds = [...new Set(rows.map((p: any) => p.rsvp_event_id).filter((id: any) => UUID.test(String(id || ''))))];
      const rsvpLinks = new Map<string, string>();
      if (rsvpIds.length) {
        const { data: evs } = await supabase.from('events').select('id, rsvp_enabled, rsvp_close_at').in('id', rsvpIds);
        for (const ev of evs || []) {
          const open = ev.rsvp_enabled === true && !(ev.rsvp_close_at && Date.parse(ev.rsvp_close_at) <= Date.now());
          if (open) rsvpLinks.set(String(ev.id), `${canaanOrigin()}/#/events/${encodeURIComponent(String(ev.id))}/rsvp`);
        }
      }
      const needsDepts = rows.some((p: any) => p.volunteer_form && !rsvpLinks.has(String(p.rsvp_event_id || '')));
      let departments: string[] = [];
      if (needsDepts) {
        const { data: depts } = await supabase.from('departments').select('name, sort_order').eq('is_active', true).order('sort_order').order('name');
        departments = (depts || []).map((d: any) => String(d.name));
      }
      return res.status(200).json({
        ok: true,
        signedIn: Boolean(viewer.userId),
        me: viewer.userId ? { name: viewer.name, phone: viewer.phone, email: viewer.email } : null,
        departments,
        popups: rows.map((p: any) => ({
          id: p.id,
          title: p.title,
          body: p.body,
          signature: p.signature || '',
          mustAnswer: p.must_answer !== false,
          volunteerForm: Boolean(p.volunteer_form),
          endsAt: p.ends_at,
          endsLabel: formatChurchTime(p.ends_at),
          translations: cleanTranslations(p.translations),
          rsvpUrl: rsvpLinks.get(String(p.rsvp_event_id || '')) || null,
          linkUrl: p.link_url || null,
          buttonLabel: p.button_label || '',
        })),
      });
    }

    // ── Public: answer a pop-up ──
    if (req.method === 'POST' && action === 'answer') {
      const id = String(body.id || '');
      if (!UUID.test(id)) return res.status(400).json({ ok: false, error: 'Unknown announcement.' });
      const { data: popup, error } = await withCols<any>((c) => supabase.from('popup_announcements').select(c).eq('id', id).maybeSingle());
      if (error && !isMissing(error)) throw error;
      if (!popup) return res.status(404).json({ ok: false, error: 'This announcement is no longer available.' });
      if (!popupLive(popup)) {
        return res.status(410).json({ ok: false, closed: true, error: `This closed on ${formatChurchTime(popup.ended_at || popup.ends_at)}. Please contact Church Administration.` });
      }
      if (popup.audience_department_id && !viewer.departmentIds.includes(String(popup.audience_department_id))) {
        return res.status(403).json({ ok: false, error: 'This announcement is for members of another department.' });
      }
      const answer = String(body.answer || '');
      if (!['acknowledged', 'declined', 'registered'].includes(answer)) return res.status(400).json({ ok: false, error: 'Choose an answer.' });
      let form: any = null;
      if (answer === 'registered') {
        if (!popup.volunteer_form) return res.status(400).json({ ok: false, error: 'This announcement has no sign-up form.' });
        if (String(body.form?.website || '').trim()) return res.status(200).json({ ok: true }); // bot trap
        const cleaned = cleanVolunteerForm(body.form);
        if (!cleaned.ok) return res.status(400).json({ ok: false, error: (cleaned as { error: string }).error });
        form = (cleaned as { value: unknown }).value;
      }
      const source = String(body.source || '').replace(/[^\w .-]/g, '').slice(0, 30) || 'PLCC';
      const row = { announcement_id: id, user_id: viewer.userId, answer, form, source };
      if (viewer.userId) {
        const { data: existing } = await supabase.from('popup_announcement_responses').select('id, answer')
          .eq('announcement_id', id).eq('user_id', viewer.userId).maybeSingle();
        if (existing?.id) {
          // A later sign-up replaces an earlier "not this time"; nothing else is overwritten.
          if (answer === 'registered' || existing.answer !== 'registered') {
            await supabase.from('popup_announcement_responses').update({ answer, form, source, created_at: new Date().toISOString() }).eq('id', existing.id);
          }
        } else {
          await supabase.from('popup_announcement_responses').insert(row);
        }
      } else {
        // Not signed in: only sign-ups are worth keeping (the device remembers the rest).
        if (answer === 'registered') await supabase.from('popup_announcement_responses').insert(row);
      }
      if (form) await forwardSignup(supabase, popup, form, source);
      return res.status(200).json({ ok: true });
    }

    // ── Leaders ──
    if (!viewer.userId) return res.status(401).json({ ok: false, error: 'Please sign in.' });

    if (req.method === 'GET' && action === 'manage') {
      const { data: depts } = await supabase.from('departments').select('id, name').eq('is_active', true).order('sort_order').order('name');
      const all = (depts || []).map((d: any) => ({ id: String(d.id), name: String(d.name) }));
      const canChurchWide = churchWide(viewer);
      const since = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
      const { data: rsvpEvs } = await supabase.from('events').select('id, name, date, rsvp_close_at')
        .eq('rsvp_enabled', true).gte('date', since).order('date').limit(60);
      const rsvpEvents = (rsvpEvs || []).map((e: any) => ({ id: String(e.id), name: String(e.name || 'Event'), date: String(e.date || '') }));
      const myDepartments = canChurchWide ? all : all.filter((d: any) => viewer.leads.includes(d.id));
      const { data, error } = await withCols<any[]>((c) => supabase.from('popup_announcements').select(c).order('created_at', { ascending: false }).limit(200));
      if (error) {
        if (isMissing(error)) return res.status(200).json({ ok: true, setupNeeded: true, message: SETUP_MSG, canChurchWide, departments: myDepartments, announcements: [] });
        throw error;
      }
      const mine = (data || []).filter((p: any) => canManage(viewer, p));
      const counts = new Map<string, { registered: number; declined: number; acknowledged: number }>();
      if (mine.length) {
        const { data: resp } = await supabase.from('popup_announcement_responses').select('announcement_id, answer').in('announcement_id', mine.map((p: any) => p.id));
        for (const r of resp || []) {
          const c = counts.get(r.announcement_id) || { registered: 0, declined: 0, acknowledged: 0 };
          (c as any)[r.answer] = ((c as any)[r.answer] || 0) + 1;
          counts.set(r.announcement_id, c);
        }
      }
      const { data: creators } = mine.length
        ? await supabase.from('users').select('id, name').in('id', [...new Set(mine.map((p: any) => p.created_by).filter(Boolean))])
        : { data: [] };
      const nameOf = new Map((creators || []).map((u: any) => [String(u.id), String(u.name || 'Leader')]));
      const deptName = new Map(all.map((d: any) => [d.id, d.name]));
      return res.status(200).json({
        ok: true,
        canChurchWide,
        canPublish: canChurchWide || myDepartments.length > 0,
        canTranslate: hasTranslationsColumn,
        canLinkRsvp: optionalCols.rsvp_event_id,
        canChooseButton: optionalCols.button_label && optionalCols.link_url,
        rsvpEvents,
        canAutoTranslate: hasTranslationsColumn && Boolean(translateKey()),
        departments: myDepartments,
        announcements: mine.map((p: any) => ({
          ...p,
          live: popupLive(p),
          audienceName: p.audience_department_id ? deptName.get(String(p.audience_department_id)) || 'Department' : 'Whole church',
          createdByName: nameOf.get(String(p.created_by)) || '',
          counts: counts.get(p.id) || { registered: 0, declined: 0, acknowledged: 0 },
        })),
      });
    }

    if (req.method === 'GET' && action === 'responses') {
      const id = String(req.query?.id || '');
      const { data: popup } = await withCols<any>((c) => supabase.from('popup_announcements').select(c).eq('id', id).maybeSingle());
      if (!popup || !canManage(viewer, popup)) return res.status(404).json({ ok: false, error: 'Announcement not found.' });
      const { data: rows, error } = await supabase.from('popup_announcement_responses')
        .select('id, user_id, answer, form, source, created_at').eq('announcement_id', id).order('created_at', { ascending: false }).limit(5000);
      if (error) throw error;
      const ids = [...new Set((rows || []).map((r: any) => r.user_id).filter(Boolean))];
      const { data: users } = ids.length ? await supabase.from('users').select('id, name').in('id', ids) : { data: [] };
      const nameOf = new Map((users || []).map((u: any) => [String(u.id), String(u.name || '')]));
      return res.status(200).json({ ok: true, responses: (rows || []).map((r: any) => ({ ...r, accountName: r.user_id ? nameOf.get(String(r.user_id)) || '' : '' })) });
    }

    if (req.method === 'POST' && (action === 'create' || action === 'update')) {
      const cleaned = cleanPopupInput(body);
      if (!cleaned.ok) return res.status(400).json({ ok: false, error: (cleaned as { error: string }).error });
      const input = (cleaned as { value: PopupInput }).value;
      if (input.rsvpEventId) {
        const { data: ev } = await supabase.from('events').select('id, rsvp_enabled').eq('id', input.rsvpEventId).maybeSingle();
        if (!ev || ev.rsvp_enabled !== true) return res.status(400).json({ ok: false, error: 'That event doesn’t have an RSVP sign-up page. Choose another, or none.' });
      }
      if (!canPublishTo({ role: viewer.role, inAdministration: viewer.inAdministration, leadsDepartmentIds: viewer.leads, audience: input.audience })) {
        return res.status(403).json({
          ok: false,
          error: input.audience.kind === 'everyone'
            ? 'Only church leadership or the Administration department can send to the whole church. Choose your department instead.'
            : 'You can only send to a department you lead.',
        });
      }
      if (action === 'create') {
        let { data, error } = await supabase.from('popup_announcements').insert({ ...toRow(input), created_by: viewer.userId }).select('id').single();
        if (error && missingTranslations(error)) {
          ({ data, error } = await supabase.from('popup_announcements').insert({ ...toRow(input), created_by: viewer.userId }).select('id').single());
        }
        if (error) {
          if (isMissing(error)) return res.status(503).json({ ok: false, error: SETUP_MSG });
          throw error;
        }
        return res.status(200).json({ ok: true, id: data.id });
      }
      const id = String(body.id || '');
      const { data: existing } = await withCols<any>((c) => supabase.from('popup_announcements').select(c).eq('id', id).maybeSingle());
      if (!existing || !canManage(viewer, existing)) return res.status(404).json({ ok: false, error: 'Announcement not found.' });
      let { error } = await supabase.from('popup_announcements').update({ ...toRow(input), updated_at: new Date().toISOString() }).eq('id', id);
      if (error && missingTranslations(error)) {
        ({ error } = await supabase.from('popup_announcements').update({ ...toRow(input), updated_at: new Date().toISOString() }).eq('id', id));
      }
      if (error) throw error;
      return res.status(200).json({ ok: true, id });
    }

    if (req.method === 'POST' && action === 'translate') {
      const canPost = churchWide(viewer) || viewer.leads.length > 0;
      if (!canPost) return res.status(403).json({ ok: false, error: 'Only leaders can use translation.' });
      if (!translateKey()) return res.status(503).json({ ok: false, error: 'Automatic translation isn’t set up. Type the translation instead.' });
      const target = body.target === 'sw' ? 'sw' : body.target === 'lg' ? 'lg' : null;
      if (!target) return res.status(400).json({ ok: false, error: 'Choose Luganda or Kiswahili.' });
      const title = String(body.title || '').slice(0, 120);
      const text = String(body.body || '').slice(0, 4000);
      const signature = String(body.signature || '').slice(0, 120);
      try {
        const [t, b, sig] = await machineTranslate([title || ' ', text || ' ', signature || ' '], target);
        return res.status(200).json({ ok: true, title: t.trim(), body: b.trim(), signature: signature ? sig.trim() : '' });
      } catch {
        return res.status(502).json({ ok: false, error: 'Translation didn’t work this time. Try again, or type it in.' });
      }
    }

    if (req.method === 'POST' && action === 'end') {
      const id = String(body.id || '');
      const { data: existing } = await withCols<any>((c) => supabase.from('popup_announcements').select(c).eq('id', id).maybeSingle());
      if (!existing || !canManage(viewer, existing)) return res.status(404).json({ ok: false, error: 'Announcement not found.' });
      const { error } = await supabase.from('popup_announcements').update({ ended_at: new Date().toISOString(), ended_by: viewer.userId }).eq('id', id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action.' });
  } catch (e) {
    console.error('[popups]', (e as any)?.message || e);
    return res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' });
  }
}
