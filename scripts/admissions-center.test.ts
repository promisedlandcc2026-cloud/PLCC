import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdmissionsDb } from './admissions-test-db.mjs';
import { vaultEmailAddress } from '../api/_utils/emailFrom.ts';
import { duplicateVerdict } from '../lib/admissionRules.ts';
import { admissionsCsv } from '../lib/admissionsExport.ts';
import { handleAdmissions, purgeDeletedApplicants, deletedApplicantIds } from '../api/_utils/admissionsHandler.ts';

const SUPER = { role: 'SUPER_ADMIN', admissions: false };
const ADMIN = { role: 'ADMIN', admissions: true };
const TEAM = { role: 'PASTOR', admissions: true };
const PLAIN_ADMIN = { role: 'ADMIN', admissions: false };
const PHOTO = 'https://example.test/admission-photos/abc-1.jpg';

async function setup(options?: { center?: boolean }): Promise<any> {
  const world = await createAdmissionsDb(options);
  const staff = await world.add({ name: 'Staff Person', email: 'staff@example.test', role: 'SUPER_ADMIN' });
  const log: any[] = [];
  const mail: any[] = [];
  const state: { mailError: any } = { mailError: null };
  const call = async (who, method, body = {}, query = {}) => {
    let status = 0, json: any;
    const res = { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } };
    await handleAdmissions({ method, body, query }, res, world.admin, {
      actor: { id: staff, name: 'Staff Person', ...who }, audit: async (e) => log.push(e), forget() {}, ensureMember: async () => null,
      notifyReady: async () => null, from: 'PLCC <x@example.test>',
      getResend: async () => ({ batch: { send: async (list) => { if (state.mailError) return { error: state.mailError }; mail.push(...list); return { data: {}, error: null }; } } }),
    });
    return { status, ...json };
  };
  const role = async (id) => ((await world.db.query('SELECT role FROM users WHERE id=$1', [id])).rows[0] as any)?.role;
  return { ...world, call, log, mail, state, role, staff };
}

test('statuses and admission follow the rules, including photo exceptions and older accounts', async () => {
  const t = await setup();
  const verify = await t.add({ name: 'Anna Verify', email: 'anna@example.test', photo: PHOTO });
  const photo = await t.add({ name: 'Bella Photo', email: 'bella@example.test', verified: true });
  const replace = await t.add({ name: 'Cathy Replace', email: 'cathy@example.test', verified: true, photo: PHOTO, photoReason: 'Too dark' });
  const ready = await t.add({ name: 'Doris Ready', email: 'doris@example.test', verified: true, photo: PHOTO });
  const waived = await t.add({ name: 'Emma Waived', phone: '+256780000001', verified: true, waived: true });
  const older = await t.add({ name: 'Fiona Older', email: 'fiona@example.test', verified: true, required: false });
  const list = await t.call(TEAM, 'GET');
  const status = Object.fromEntries(list.people.map((p) => [p.id, p.status]));
  assert.deepEqual(status, { [verify]: 'verify', [photo]: 'photo', [replace]: 'photo', [ready]: 'ready', [waived]: 'ready', [older]: 'ready' });
  for (const id of [verify, photo, replace]) {
    assert.equal((await t.call(SUPER, 'POST', { userId: id, photoUrl: PHOTO })).status, 409);
    assert.equal(await t.role(id), 'PENDING');
  }
  assert.equal((await t.call(TEAM, 'POST', { userId: ready, photoUrl: 'https://example.test/old.jpg' })).status, 409, 'a changed photo must be looked at again');
  assert.equal((await t.call(PLAIN_ADMIN, 'POST', { userId: ready, photoUrl: PHOTO })).status, 403);
  for (const id of [ready, waived, older]) {
    assert.equal((await t.call(TEAM, 'POST', { userId: id, photoUrl: PHOTO })).status, 200);
    assert.equal(await t.role(id), 'MEMBER');
  }
});

test('duplicates need a review first, and a new match is flagged again', async () => {
  const t = await setup();
  const member = await t.add({ name: 'Grace Nabbanja', email: 'g.nabbanja@example.test', role: 'MEMBER' });
  const copy = await t.add({ name: 'Nabbanja Grace', email: 'other@example.test', verified: true, photo: PHOTO });
  assert.equal((await t.call(TEAM, 'GET')).people[0].status, 'duplicate');
  assert.match((await t.call(TEAM, 'POST', { userId: copy, photoUrl: PHOTO })).error, /duplicate/);
  assert.equal((await t.call(TEAM, 'POST', { action: 'remind', userId: copy })).status, 409);
  assert.equal((await t.call(TEAM, 'POST', { action: 'clear_duplicates', userId: copy, reviewedIds: [] })).status, 409);
  assert.equal((await t.call(TEAM, 'POST', { action: 'clear_duplicates', userId: copy, reviewedIds: [member] })).status, 200);
  assert.equal((await t.call(TEAM, 'GET')).people[0].status, 'ready');
  const later = await t.add({ name: 'Grace Nabbanja', email: 'third@example.test' });
  assert.match((await t.call(TEAM, 'POST', { userId: copy, photoUrl: PHOTO })).error, /duplicate/);
  await t.call(SUPER, 'POST', { action: 'delete', userIds: [later], reason: 'Duplicate registration' });
  assert.equal((await t.call(TEAM, 'POST', { userId: copy, photoUrl: PHOTO })).status, 200, 'deleting the other copy settles it');
});

test('each duplicate says whether the other account is Active in Canaan, verified, or neither', async () => {
  const t = await setup();
  const active = await t.add({ name: 'Active Person', email: 'active.person@one.test', role: 'MEMBER' });
  const a = await t.add({ name: 'Person Active', email: 'second@two.test' });
  const linked = await t.add({ name: 'Linked Person', email: 'linked@one.test', role: 'MEMBER' });
  // This sign-in belongs to a different directory entry, and that entry is Inactive.
  const entry = await t.add({ name: 'Zed Directoryonly', email: 'zed@nine.test', role: 'MEMBER' });
  await t.db.query("UPDATE members SET status='Inactive' WHERE id=$1", [entry]);
  await t.db.query('INSERT INTO user_member_links VALUES ($1,$2)', [linked, entry]);
  const b = await t.add({ name: 'Person Linked', email: 'linkcopy@two.test' });
  const c1 = await t.add({ name: 'Neither Verified', email: 'neither@one.test' });
  const c2 = await t.add({ name: 'Verified Neither', email: 'copy@two.test' });
  const d1 = await t.add({ name: 'Onlyone Proven', email: 'proven@one.test', verified: true });
  const d2 = await t.add({ name: 'Proven Onlyone', email: 'unproven@two.test' });
  const people = Object.fromEntries((await t.call(TEAM, 'GET')).people.map((p: any) => [p.id, p]));
  const verdict = (id: string) => duplicateVerdict(people[id].verification.length > 0, people[id].duplicates);
  assert.deepEqual([a, b, c1, c2, d1, d2].map(verdict), ['active', 'member', 'none', 'none', 'this_verified', 'other_verified']);
  assert.deepEqual([people[a].duplicates[0].id, people[a].duplicates[0].directory], [active, 'Active']);
  assert.equal(people[b].duplicates[0].directory, 'Inactive');
  assert.equal(people[c1].duplicates[0].directory, 'Visitor');
  assert.equal(duplicateVerdict(false, [{ status: 'member', verified: true, directory: null }]), 'member', 'never claims Active when it could not be confirmed');
});

test('deleting needs authority, a reason, and a typed count for bulk; members are never deleted', async () => {
  const t = await setup();
  const [a, b, c] = [await t.add({ name: 'One Person', email: 'a1@example.test' }), await t.add({ name: 'Two People', email: 'b2@example.test' }), await t.add({ name: 'Three Folks', email: 'c3@example.test' })];
  const member = await t.add({ name: 'Real Member', email: 'm@example.test', role: 'MEMBER' });
  const del = (who: any, userIds: string[], extra: object = {}) => t.call(who, 'POST', { action: 'delete', userIds, reason: 'Test account', ...extra });
  assert.equal((await del(TEAM, [a])).status, 403);
  assert.equal((await del(PLAIN_ADMIN, [a])).status, 403);
  assert.equal((await t.call(TEAM, 'GET', {}, { view: 'deleted' })).status, 403);
  assert.equal((await del(ADMIN, [a], { reason: '' })).status, 400);
  assert.equal((await del(ADMIN, [a], { reason: 'Other' })).status, 400);
  assert.equal((await del(ADMIN, [a, b], { confirmCount: 2 })).status, 403, 'bulk is Super Admin only');
  assert.equal((await del(SUPER, [a, b])).status, 400, 'bulk needs the typed count');
  assert.equal((await del(SUPER, Array.from({ length: 26 }, (_, i) => `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`), { confirmCount: 26 })).status, 400);
  assert.equal((await del(SUPER, [member])).status, 409);
  assert.equal(await t.role(member), 'MEMBER');
  t.admin.failBan = true;
  assert.equal((await del(ADMIN, [a])).status, 409, 'if sign-in cannot be blocked the deletion is undone');
  assert.equal((await t.call(ADMIN, 'GET')).people.length, 3);
  t.admin.failBan = false;
  assert.equal((await del(ADMIN, [a])).status, 200);
  assert.deepEqual((await del(SUPER, [a, b, c], { confirmCount: 3 })), { status: 200, ok: true, deleted: [b, c], failed: [a] });
  assert.equal(t.log.filter((e) => e.action === 'Pending applicant deleted').length, 3);
  assert.equal((await deletedApplicantIds(t.admin)).size, 3);
});

test('a deleted application is frozen, can be restored, and is removed after 30 days', async () => {
  const t = await setup();
  const id = await t.add({ name: 'Helen Frozen', email: 'h@example.test', verified: true, photo: PHOTO });
  const gone = await t.add({ name: 'Irene Gone', email: 'i@example.test' });
  for (const userId of [id, gone]) await t.call(ADMIN, 'POST', { action: 'delete', userIds: [userId], reason: 'Other', note: 'Wrong church' });
  assert.ok(t.banned.has(id));
  await assert.rejects(t.db.query("UPDATE users SET role='MEMBER' WHERE id=$1", [id]), /deleted by Admissions/, 'no other screen can approve it');
  await assert.rejects(t.db.query(`UPDATE users SET notification_prefs='{"onboarding":{"completedAt":"x"}}' WHERE id=$1`, [id]), /deleted by Admissions/);
  const list = await t.call(ADMIN, 'GET', {}, { view: 'deleted' });
  assert.equal(list.people.length, 2);
  assert.equal(list.people[0].daysLeft, 30);
  assert.equal(list.people[0].deletedBy, 'Staff Person');
  assert.equal((await t.call(TEAM, 'POST', { action: 'restore', userId: id })).status, 403);
  assert.equal((await t.call(ADMIN, 'POST', { action: 'restore', userId: id })).status, 200);
  assert.ok(!t.banned.has(id));
  assert.equal((await t.call(ADMIN, 'GET')).people[0].status, 'ready');
  const audit = async () => null;
  assert.deepEqual(await purgeDeletedApplicants(t.admin, audit), { purged: 0 }, 'nothing goes early');
  await t.db.query("UPDATE admission_records SET deleted_at=now()-interval '31 days' WHERE user_id=$1", [gone]);
  assert.match((await t.call(ADMIN, 'POST', { action: 'restore', userId: gone })).error, /ended/);
  assert.deepEqual(await purgeDeletedApplicants(t.admin, audit), { purged: 1 });
  assert.equal(await t.role(gone), undefined);
  assert.equal(await t.role(id), 'PENDING');
});

test('reminders go once a day, only for outstanding steps, and a failed send can be retried', async () => {
  const t = await setup();
  const a = await t.add({ name: 'Jane Verify', email: 'jane@example.test' });
  const b = await t.add({ name: 'Kate Photo', email: 'kate@example.test', verified: true });
  const c = await t.add({ name: 'Lucy Ready', email: 'lucy@example.test', verified: true, photo: PHOTO });
  t.state.mailError = { message: 'limit' };
  assert.equal((await t.call(TEAM, 'POST', { action: 'remind', userIds: [a, b, c] })).status, 502);
  t.state.mailError = null;
  const sent = await t.call(TEAM, 'POST', { action: 'remind', userIds: [a, b, c] });
  assert.deepEqual([sent.sent.sort(), sent.skipped], [[a, b], 1]);
  assert.match(t.mail.find((m) => m.to[0] === 'jane@example.test').text, /6-digit code/);
  assert.match(t.mail.find((m) => m.to[0] === 'kate@example.test').text, /clear photo/);
  assert.equal((await t.call(TEAM, 'POST', { action: 'remind', userIds: [a] })).status, 409);
  assert.equal(t.mail.length, 2);
});

test('browsers cannot read the records, delete applicants or call the functions directly', async () => {
  const t = await setup();
  const id = await t.add({ name: 'Mary Direct', email: 'mary@example.test' });
  const as = (sql) => t.db.transaction(async (tx) => { await tx.exec('SET LOCAL ROLE authenticated'); return tx.query(sql); });
  await assert.rejects(as('SELECT * FROM admission_records'), { code: '42501' });
  await assert.rejects(as(`DELETE FROM users WHERE id='${id}'`), /authorized server/);
  await assert.rejects(as(`SELECT delete_pending_applicant('${id}','${id}','x',null)`), { code: '42501' });
  await assert.rejects(as(`SELECT * FROM claim_admission_reminders(ARRAY['${id}']::uuid[])`), { code: '42501' });
});

test('before the database update, the page still lists and admits, and nothing can be deleted', async () => {
  const t = await setup({ center: false });
  const id = await t.add({ name: 'Nora Early', email: 'nora@example.test', verified: true, photo: PHOTO });
  const list = await t.call(SUPER, 'GET');
  assert.equal(list.setupNeeded, true);
  assert.match((await t.call(SUPER, 'POST', { action: 'delete', userIds: [id], reason: 'Test account' })).error, /database update/);
  assert.equal((await t.call(TEAM, 'POST', { userId: id, photoUrl: PHOTO })).status, 200);
});

test('more than 1,000 accounts are all read', async () => {
  const t = await setup();
  await t.db.query(`INSERT INTO users(id,name,email) SELECT gen_random_uuid(), 'Person '||chr(65+(g/676)%26)||chr(65+(g/26)%26)||chr(65+g%26)||'x'||g, g||'person@example'||g||'.test' FROM generate_series(1,1100) g`);
  assert.equal((await t.call(TEAM, 'GET')).people.length, 1100);
});

test('the spreadsheet cannot run applicant text as a formula', () => {
  assert.equal(admissionsCsv([['=HYPERLINK("x")', 'Ann "A"']]), '\uFEFF"\'=HYPERLINK(""x"")","Ann ""A"""');
});

test('emails never go out from a personal mailbox, which Resend always rejects', () => {
  assert.equal(vaultEmailAddress({ VAULT_EMAIL_FROM: 'promisedlandcc2026@gmail.com' }), 'updates@plccone.org');
  assert.equal(vaultEmailAddress({ VAULT_EMAIL_FROM: 'PLCC <a@gmail.com>', EMAIL_FROM: 'news@plccone.org' }), 'news@plccone.org');
  assert.equal(vaultEmailAddress({ VAULT_EMAIL_FROM: 'PLCC <hello@plccone.org>' }), 'hello@plccone.org');
  assert.equal(vaultEmailAddress({}), 'updates@plccone.org');
});
