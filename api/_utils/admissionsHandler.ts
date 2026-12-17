/**
 * PLCC ONE Member Admissions Center (Dec 17 2026).
 * Every rule is checked here, on the server, whatever the page shows:
 *   admit     Super Admins and the "Admit new members" right; requirements met and duplicates reviewed
 *   remind    the same team; at most once a day per applicant
 *   delete    Super Admins, and Admins who hold the right; pending applicants only; reason required
 *   bulk      more than one deletion at a time: Super Admins only
 *   restore   the same people who can delete, within 30 days
 */
import { admissionPhotoStatus, matchesSignupContact } from '../../lib/admissionPhoto.js';
import { findDuplicates, type DupAccount } from '../../lib/admissionDuplicates.js';
import {
  admissionPermissions, admissionStatus, outstanding, reminderText,
  DAY_MS, DELETE_REASONS, MAX_BULK_DELETE, MAX_BULK_REMIND, RECOVERY_DAYS, REMINDER_HOURS,
} from '../../lib/admissionRules.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_EMAIL = /@phone\.awcvault\.invalid$/i;

export type AdmissionsContext = {
  actor: { id: string; name: string; role: string; admissions: boolean };
  audit: (entry: Record<string, unknown>) => Promise<unknown>;
  forget: (userId: string) => void;
  ensureMember: (row: any) => Promise<unknown>;
  notifyReady: (userId: string) => Promise<unknown>;
  getResend: () => Promise<any>;
  from: string;
};

type Record_ = {
  user_id: string; duplicates_cleared: string[]; reminded_at: string | null;
  deleted_at: string | null; deleted_by: string | null; deleted_reason: string | null; deleted_note: string | null;
};

const tableMissing = (error: any) =>
  ['42P01', 'PGRST205', 'PGRST202', '42883'].includes(String(error?.code || '')) || /admission_records.*(does not exist|schema cache)/i.test(String(error?.message || ''));

const SETUP = 'This needs the Admissions Center database update first (supabase/migrations/20261217010000_member_admissions_center.sql).';

class Problem extends Error {
  constructor(readonly status: number, message: string, readonly extra: Record<string, unknown> = {}) { super(message); }
}

/** Supabase returns at most 1,000 rows at a time; read them all so nobody is silently left out. */
async function readAll(build: () => any): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  return rows;
}

/** Null when the database update has not been run yet. */
async function readRecords(admin: any): Promise<Map<string, Record_> | null> {
  try {
    const rows = await readAll(() => admin.from('admission_records').select('*').order('user_id'));
    return new Map(rows.map((row: Record_) => [row.user_id, row]));
  } catch (error) {
    if (tableMissing(error)) return null;
    throw error;
  }
}

/** Deleted applicants, so Staff & Roles and Members can leave them out too. */
export async function deletedApplicantIds(admin: any): Promise<Set<string>> {
  try {
    const rows = await readAll(() => admin.from('admission_records').select('user_id').not('deleted_at', 'is', null).order('user_id'));
    return new Set(rows.map((row) => String(row.user_id)));
  } catch (error: any) {
    if (!tableMissing(error)) console.warn('[admissions] deleted list unavailable:', error?.message || error);
    return new Set();
  }
}

const isSystemAccount = (u: any) =>
  /@awc-vault\.local$/i.test(String(u.email || '')) || /^TEST\s*[—-]/.test(String(u.name || '')) || /Phase 2\.\d/i.test(String(u.name || ''));

const contactFor = (u: any) => PHONE_EMAIL.test(String(u.email || ''))
  ? (u.phone ? String(u.phone) : String(u.email).split('@')[0]) : String(u.email || u.phone || '');

const asAccount = (u: any): DupAccount => ({
  id: String(u.id), name: String(u.name || ''), email: String(u.email || '').toLowerCase(), phone: String(u.phone || ''), role: String(u.role || ''),
});

/** Active / Visitor / Inactive, exactly as Canaan → Members shows it. Missing means it could not be confirmed. */
async function directoryStatus(admin: any, userIds: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let at = 0; at < userIds.length; at += 75) {
    const ids = userIds.slice(at, at + 75);
    const links = await admin.from('user_member_links').select('user_id, member_id').in('user_id', ids);
    const memberOf = new Map<string, string>(ids.map((id) => [id, id]));
    for (const link of links.data || []) if (link.member_id) memberOf.set(link.user_id, link.member_id);
    const members = await admin.from('members').select('id, status').in('id', [...new Set(memberOf.values())]);
    if (links.error || members.error) {
      console.warn('[admissions] directory status unavailable:', (links.error || members.error)?.message);
      continue;
    }
    const status = new Map<string, string>((members.data || []).map((m: any) => [m.id, m.status]));
    for (const [userId, memberId] of memberOf) if (status.get(memberId)) found.set(userId, status.get(memberId)!);
  }
  return found;
}

/** Everyone waiting, with the facts the rules need. Pass ids to check particular people before acting. */
async function loadPending(admin: any, onlyIds?: string[]) {
  const [records, pending, everyoneRows] = await Promise.all([
    readRecords(admin),
    readAll(() => admin.from('users').select('*').eq('role', 'PENDING').order('created_at', { ascending: false }).order('id')),
    readAll(() => admin.from('users').select('id, name, email, phone, role, created_at').order('id')),
  ]);
  const isDeleted = (id: string) => Boolean(records?.get(id)?.deleted_at);
  const applicants = pending.filter((u) => !isSystemAccount(u) && !isDeleted(u.id));
  const proofs = new Map<string, { method: string; contact: string }[]>();
  for (let at = 0; at < applicants.length; at += 75) {
    const { data, error } = await admin.from('signup_contact_verifications').select('user_id, method, contact')
      .in('user_id', applicants.slice(at, at + 75).map((u) => u.id));
    if (error) throw new Problem(503, 'Could not load contact verification. Try again shortly.');
    for (const proof of data || []) proofs.set(proof.user_id, [...(proofs.get(proof.user_id) || []), proof]);
  }
  const verifiedBy = new Map<string, string[]>(applicants.map((u) =>
    [u.id, (proofs.get(u.id) || []).filter((proof) => matchesSignupContact(u, proof)).map((proof) => proof.method)]));
  const everyone = everyoneRows.filter((u) => !isSystemAccount(u) && !isDeleted(u.id)).map(asAccount);
  const wanted = onlyIds ? applicants.filter((u) => onlyIds.includes(u.id)) : applicants;

  const signedUp = new Map<string, string | null>(everyoneRows.map((u) => [String(u.id), u.created_at || null]));
  const people = wanted.map((u) => {
    const verification = verifiedBy.get(u.id) || [];
    const photo = admissionPhotoStatus(u);
    const record = records?.get(u.id);
    const cleared = new Set(record?.duplicates_cleared || []);
    const duplicates = findDuplicates({ ...asAccount(u), role: 'PENDING' }, everyone.filter((other) => !cleared.has(other.id)),
      (id) => Boolean(verifiedBy.get(id)?.length))
      // Everyone still waiting is a Visitor in Canaan; admitted matches are looked up below.
      .map((d) => ({ ...d, signedUpAt: signedUp.get(d.id) || null, directory: (d.status === 'waiting' ? 'Visitor' : null) as string | null }));
    const need = outstanding(verification.length > 0, photo);
    const status = admissionStatus(verification.length > 0, photo, duplicates.length > 0);
    const remindedAt = record?.reminded_at || null;
    const path = u.notification_prefs?.onboarding?.path;
    return {
      id: String(u.id),
      name: String(u.name || '').trim() || 'New member',
      contact: contactFor(u),
      canEmail: Boolean(u.email) && !PHONE_EMAIL.test(String(u.email)),
      phone: u.phone ? String(u.phone) : null,
      signedUpAt: u.created_at || null,
      path: path === 'new' || path === 'current' ? path : null,
      verification, photo, duplicates, status, need, remindedAt,
      // Before the database update there is nowhere to save a duplicate review, so it cannot be demanded yet.
      canAdmit: need === 'ready' && (status !== 'duplicate' || !records),
      canRemind: Boolean(records) && (status === 'verify' || status === 'photo') &&
        (!remindedAt || Date.now() - Date.parse(remindedAt) >= REMINDER_HOURS * 3_600_000),
    };
  });
  const directory = await directoryStatus(admin, [...new Set(people.flatMap((p) => p.duplicates.filter((d) => d.status === 'member').map((d) => d.id)))]);
  for (const p of people) for (const d of p.duplicates) if (d.status === 'member') d.directory = directory.get(d.id) || null;
  return { people, records };
}

async function listDeleted(admin: any) {
  const records = await readRecords(admin);
  if (!records) throw new Problem(409, SETUP, { setupNeeded: true });
  const rows = [...records.values()].filter((r) => r.deleted_at);
  const ids = [...new Set(rows.flatMap((r) => [r.user_id, r.deleted_by].filter(Boolean) as string[]))];
  const users = new Map<string, any>();
  for (let at = 0; at < ids.length; at += 75) {
    const { data, error } = await admin.from('users').select('id, name, email, phone, role, created_at').in('id', ids.slice(at, at + 75));
    if (error) throw error;
    for (const u of data || []) users.set(u.id, u);
  }
  return rows.map((r) => {
    const u = users.get(r.user_id) || {};
    const purgeAt = Date.parse(r.deleted_at!) + RECOVERY_DAYS * DAY_MS;
    return {
      id: r.user_id, name: String(u.name || '').trim() || 'New member', contact: contactFor(u), signedUpAt: u.created_at || null,
      deletedAt: r.deleted_at, deletedBy: users.get(r.deleted_by || '')?.name || 'Former staff member',
      reason: r.deleted_reason, note: r.deleted_note, daysLeft: Math.max(0, Math.ceil((purgeAt - Date.now()) / DAY_MS)),
    };
  }).sort((a, b) => Date.parse(b.deletedAt!) - Date.parse(a.deletedAt!));
}

/** Blocks (or unblocks) sign-in. An account with no sign-in has nothing to block. */
async function setSignInBlocked(admin: any, userId: string, blocked: boolean) {
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: blocked ? '876000h' : 'none' });
  if (error && Number(error.status) !== 404 && error.code !== 'user_not_found') throw error;
}

const readIds = (body: any, max: number) => {
  const raw = Array.isArray(body?.userIds) ? body.userIds : [body?.userId];
  const ids = [...new Set(raw.map((id: unknown) => String(id || '').trim().toLowerCase()))] as string[];
  if (!ids.length || !ids.every((id) => UUID.test(id))) throw new Problem(400, 'Choose an applicant.');
  if (ids.length > max) throw new Problem(400, `Choose up to ${max} applicants at a time.`);
  return ids;
};

async function admit(admin: any, ctx: AdmissionsContext, body: any) {
  const [id] = readIds({ userId: body?.userId }, 1);
  const { people } = await loadPending(admin, [id]);
  const person = people[0];
  if (!person) throw new Problem(409, 'The application changed or was already admitted. Reload the list and try again.');
  if (person.need === 'verify') throw new Problem(409, 'Verification needed before approval. Ask this person to sign in with the code sent to their email or phone.');
  if (person.need === 'photo') throw new Problem(409, 'A profile photo or an authorized photo exception is needed before approval.');
  if (!person.canAdmit) throw new Problem(409, 'Review the possible duplicate before admitting this person.');
  let query = admin.from('users').update({ role: 'MEMBER' }).eq('id', id).eq('role', 'PENDING');
  // Admit only the photo that was on screen.
  if (person.photo.url && !person.photo.waived) {
    if (body?.photoUrl !== person.photo.url) throw new Problem(409, 'The profile photo changed. Reload the list and review the new photo.');
    query = query.eq('admission_photo_url', person.photo.url);
  }
  const { data, error } = await query.select('*').maybeSingle();
  if (error?.code === '23514') throw new Problem(409, error.message);
  if (error) throw error;
  if (!data) throw new Problem(409, 'The application changed or was already admitted. Reload the list and try again.');
  ctx.forget(id);
  // Directory: lift the entry from "Visitor" to "Active". Best effort.
  await ctx.ensureMember(data).catch(() => null);
  await ctx.audit({ action: 'New Member Admitted', details: { name: data.name, by: ctx.actor.name }, resourceId: id, severity: 'info' });
  return { admitted: { id, name: person.name } };
}

async function reviewPhoto(admin: any, ctx: AdmissionsContext, body: any) {
  const [id] = readIds({ userId: body?.userId }, 1);
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < 3 || reason.length > 1500) throw new Problem(400, 'Enter a reason (3–1,500 characters).');
  const replace = body.action === 'replace_photo';
  const photoUrl = typeof body?.photoUrl === 'string' ? body.photoUrl : '';
  if (replace && !photoUrl) throw new Problem(400, 'Choose a submitted photo.');
  let query = admin.from('users').update({ admission_photo_reason: replace ? reason : null, admission_photo_waived: !replace })
    .eq('id', id).eq('role', 'PENDING').eq('admission_photo_required', true);
  if (replace) query = query.eq('admission_photo_url', photoUrl).eq('admission_photo_waived', false);
  const { data, error } = await query.select('id').maybeSingle();
  if (error) throw new Problem(503, 'Could not save the photo review.');
  if (!data) throw new Problem(409, 'The application changed. Reload the list and try again.');
  await ctx.audit({
    action: replace ? 'Admission photo replacement requested' : 'Admission photo exception granted',
    details: { reason }, resourceId: id, severity: 'info',
  });
  if (!replace) await ctx.notifyReady(id);
  return {};
}

/** Staff looked at the matching accounts and this application should go ahead. */
async function clearDuplicates(admin: any, ctx: AdmissionsContext, body: any) {
  const [id] = readIds({ userId: body?.userId }, 1);
  const { people, records } = await loadPending(admin, [id]);
  if (!records) throw new Problem(409, SETUP, { setupNeeded: true });
  const person = people[0];
  if (!person) throw new Problem(409, 'The application changed. Reload the list and try again.');
  const reviewed = new Set((Array.isArray(body?.reviewedIds) ? body.reviewedIds : []).map(String));
  // Only the accounts that were on screen count as reviewed; a newer match is flagged again.
  const matches = person.duplicates.map((d) => d.id).filter((match) => reviewed.has(match));
  if (!matches.length) throw new Problem(409, 'The matching accounts changed. Reload the list and review them again.');
  const { error } = await admin.from('admission_records').upsert(
    { user_id: id, duplicates_cleared: [...new Set([...(records.get(id)?.duplicates_cleared || []), ...matches])] }, { onConflict: 'user_id' });
  if (error) throw error;
  await ctx.audit({ action: 'Possible duplicate reviewed', details: { name: person.name, matches, by: ctx.actor.name }, resourceId: id, severity: 'info' });
  return {};
}

async function remind(admin: any, ctx: AdmissionsContext, body: any) {
  const ids = readIds(body, MAX_BULK_REMIND);
  const { people, records } = await loadPending(admin, ids);
  if (!records) throw new Problem(409, SETUP, { setupNeeded: true });
  const eligible = people.filter((p) => p.canRemind && p.canEmail);
  if (!eligible.length) throw new Problem(409, 'No reminder is due. Applicants can be emailed once every 24 hours, and only while a step is outstanding.');
  const resend = await ctx.getResend();
  if (!resend) throw new Problem(503, 'Email is not set up on the server, so no reminder was sent.');
  const claim = await admin.rpc('claim_admission_reminders', { p_users: eligible.map((p) => p.id) });
  if (claim.error) throw claim.error;
  const claimed = new Set((claim.data || []).map((row: any) => String(typeof row === 'string' ? row : row.claim_admission_reminders ?? row.user_id)));
  const sending = eligible.filter((p) => claimed.has(p.id));
  if (!sending.length) throw new Problem(409, 'These applicants were already reminded in the last 24 hours.');
  let failure: any = null;
  try {
    const result = await resend.batch.send(sending.map((p) => ({
      from: ctx.from, to: [p.contact], reply_to: process.env.CHURCH_ADMIN_EMAIL || process.env.CONTACT_INBOX_EMAIL || 'promisedlandcc2026@gmail.com',
      ...reminderText(p.name, p.need as 'verify' | 'photo', p.photo.reason),
    })));
    failure = result?.error || null;
  } catch (error) { failure = error; }
  if (failure) {
    console.error('[admissions] reminder email failed:', failure?.message || failure);
    await admin.from('admission_records').update({ reminded_at: null }).in('user_id', sending.map((p) => p.id));
    const detail = String(failure?.message || failure?.name || '').replace(/re_[A-Za-z0-9_]+/g, 're_…').replace(/\s+/g, ' ').trim().slice(0, 200);
    throw new Problem(502, `The email service did not accept the reminder, so nothing was sent.${detail ? ` Resend said: ${detail}` : ' Please try again later.'}`);
  }
  await ctx.audit({
    action: 'Admission reminder sent', details: { count: sending.length, applicants: sending.map((p) => ({ id: p.id, step: p.need })), by: ctx.actor.name },
    resourceId: sending.length === 1 ? sending[0].id : undefined, severity: 'info',
  });
  return { sent: sending.map((p) => p.id), skipped: ids.length - sending.length };
}

async function remove(admin: any, ctx: AdmissionsContext, body: any, bulkAllowed: boolean) {
  const ids = readIds(body, MAX_BULK_DELETE);
  const reason = String(body?.reason || '');
  const note = String(body?.note || '').trim().slice(0, 300);
  if (!(DELETE_REASONS as readonly string[]).includes(reason)) throw new Problem(400, 'Choose a reason for the deletion.');
  if (reason === 'Other' && note.length < 3) throw new Problem(400, 'Explain the reason for the deletion.');
  if (ids.length > 1) {
    if (!bulkAllowed) throw new Problem(403, 'Only a Super Admin can delete more than one applicant at a time.');
    if (Number(body?.confirmCount) !== ids.length) throw new Problem(400, `Type ${ids.length} to confirm this deletion.`);
  }
  const deleted: string[] = [];
  const failed: string[] = [];
  for (const id of ids) {
    const { data: done, error } = await admin.rpc('delete_pending_applicant', { p_user: id, p_by: ctx.actor.id, p_reason: reason, p_note: note || null });
    if (error && tableMissing(error)) throw new Problem(409, SETUP, { setupNeeded: true });
    // False: already admitted, already deleted, or gone. Members are never deleted here.
    if (error || done !== true) { failed.push(id); continue; }
    try {
      await setSignInBlocked(admin, id, true);
    } catch (blockError: any) {
      console.error('[admissions] sign-in block failed:', blockError?.message || blockError);
      await admin.from('admission_records').update({ deleted_at: null, deleted_by: null, deleted_reason: null, deleted_note: null }).eq('user_id', id);
      failed.push(id);
      continue;
    }
    ctx.forget(id);
    deleted.push(id);
    await ctx.audit({
      action: 'Pending applicant deleted', details: { reason, note: note || null, by: ctx.actor.name, bulk: ids.length > 1, recoverableDays: RECOVERY_DAYS },
      resourceId: id, severity: 'warning',
    });
  }
  if (!deleted.length) throw new Problem(409, 'Nothing was deleted. The application may have been admitted or deleted already. Reload the list.');
  return { deleted, failed };
}

async function restore(admin: any, ctx: AdmissionsContext, body: any) {
  const [id] = readIds({ userId: body?.userId }, 1);
  const records = await readRecords(admin);
  if (!records) throw new Problem(409, SETUP, { setupNeeded: true });
  const record = records.get(id);
  if (!record?.deleted_at) throw new Problem(409, 'This application is no longer in Recently Deleted.');
  if (Date.now() - Date.parse(record.deleted_at) > RECOVERY_DAYS * DAY_MS) throw new Problem(409, 'The 30-day recovery period has ended.');
  await setSignInBlocked(admin, id, false);
  const { error } = await admin.from('admission_records')
    .update({ deleted_at: null, deleted_by: null, deleted_reason: null, deleted_note: null }).eq('user_id', id);
  if (error) {
    await setSignInBlocked(admin, id, true).catch(() => null);
    throw error;
  }
  ctx.forget(id);
  await ctx.audit({ action: 'Pending applicant restored', details: { by: ctx.actor.name, deletedReason: record.deleted_reason }, resourceId: id, severity: 'warning' });
  return {};
}

export async function handleAdmissions(req: any, res: any, admin: any, ctx: AdmissionsContext) {
  res.setHeader?.('Cache-Control', 'private, no-store');
  const can = admissionPermissions(ctx.actor.role, ctx.actor.admissions);
  if (!can.admit) return res.status(403).json({ ok: false, error: 'Only the Admissions team can admit new members.' });
  try {
    if (req.method === 'GET') {
      if (String(req.query?.view || '') === 'deleted') {
        if (!can.delete) throw new Problem(403, 'Only authorized administrators can see deleted applicants.');
        return res.status(200).json({ ok: true, people: await listDeleted(admin) });
      }
      const { people, records } = await loadPending(admin);
      const deletedCount = can.delete && records ? [...records.values()].filter((r) => r.deleted_at).length : 0;
      // Dec 17: tell the page whether reminder emails can actually be sent.
      const emailReady = Boolean(process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY);
      return res.status(200).json({ ok: true, people, can, setupNeeded: !records, deletedCount, emailReady });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
    const action = String(req.body?.action || 'admit');
    if (['delete', 'restore'].includes(action) && !can.delete) {
      throw new Problem(403, 'Only authorized administrators can delete or restore applicants.');
    }
    const result =
      action === 'admit' ? await admit(admin, ctx, req.body)
      : action === 'replace_photo' || action === 'waive_photo' ? await reviewPhoto(admin, ctx, req.body)
      : action === 'clear_duplicates' ? await clearDuplicates(admin, ctx, req.body)
      : action === 'remind' ? await remind(admin, ctx, req.body)
      : action === 'delete' ? await remove(admin, ctx, req.body, can.bulkDelete)
      : action === 'restore' ? await restore(admin, ctx, req.body)
      : null;
    if (!result) throw new Problem(400, 'Unknown admissions action.');
    return res.status(200).json({ ok: true, ...result });
  } catch (error: any) {
    if (error instanceof Problem) return res.status(error.status).json({ ok: false, error: error.message, ...error.extra });
    console.error('[admissions]', error?.message || error);
    return res.status(500).json({ ok: false, error: 'Something went wrong in Admissions. Please try again.' });
  }
}

/** Daily: permanently remove applicants whose 30-day recovery period has ended. */
export async function purgeDeletedApplicants(admin: any, audit: AdmissionsContext['audit']): Promise<{ purged: number }> {
  const cutoff = new Date(Date.now() - RECOVERY_DAYS * DAY_MS).toISOString();
  const { data, error } = await admin.from('admission_records').select('user_id, deleted_reason').lt('deleted_at', cutoff).order('deleted_at').limit(20);
  if (error) {
    if (tableMissing(error)) return { purged: 0 };
    throw error;
  }
  const { removeLoginAccount } = await import('./removeLoginAccount.js');
  let purged = 0;
  for (const { user_id: id, deleted_reason: reason } of data || []) {
    try {
      const { data: user, error: readError } = await admin.from('users').select('role, admission_photo_url').eq('id', id).maybeSingle();
      if (readError) throw readError;
      if (user?.role !== 'PENDING') continue; // Never touch a member.
      // Their own directory entry only, and only while it is still a Visitor. Linked records keep it.
      const member = await admin.from('members').delete().eq('id', id).eq('status', 'Visitor');
      if (member.error) console.warn('[admissions] directory entry kept:', member.error.message);
      const result = await removeLoginAccount(admin, id);
      const photo = String(user.admission_photo_url || '').match(/\/(admission-photos\/[a-f0-9-]+\.jpg)$/i)?.[1];
      if (photo) await admin.storage.from('avatars').remove([photo]);
      if (result === 'closed') {
        await admin.from('users').update({ admission_photo_url: null }).eq('id', id);
        await admin.from('admission_records').delete().eq('user_id', id);
      }
      await audit({ action: 'Deleted applicant permanently removed', details: { reason, result }, resourceId: id, severity: 'warning' });
      purged += 1;
    } catch (error: any) {
      console.error('[admissions] permanent removal failed:', error?.message || error);
    }
  }
  return { purged };
}
