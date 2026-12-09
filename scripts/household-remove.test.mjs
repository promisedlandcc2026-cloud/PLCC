import { test } from 'node:test';
import assert from 'node:assert/strict';
import householdMod from '../api/_utils/memberHouseholdHandler.ts';
const { removeFromHousehold } = householdMod;

/** Tiny fake Supabase: records calls, answers lookups from `rows`. */
function fake(rows, { deleteError = null } = {}) {
  const calls = [];
  const from = (table) => {
    const q = { table, op: 'select', filters: [], payload: null };
    const chain = {
      select() { return chain; },
      update(p) { q.op = 'update'; q.payload = p; return chain; },
      delete() { q.op = 'delete'; return chain; },
      eq(k, v) { q.filters.push([k, v]); return chain; },
      limit() { return chain; },
      maybeSingle() { calls.push(q); return Promise.resolve({ data: rows[table] ?? null, error: null }); },
      then(res) { calls.push(q); return Promise.resolve({ error: q.op === 'delete' && table === 'members' ? deleteError : null }).then(res); },
    };
    return chain;
  };
  return { from, calls };
}

test('family-only profile (no sign-in, email or phone) is deleted', async () => {
  const db = fake({ members: { id: 'm1', email: null, phone: '' }, users: null, user_member_links: null });
  const r = await removeFromHousehold(db, 'h1', 'm1');
  assert.deepEqual(r, { ok: true, removed: 'profile' });
  assert.ok(db.calls.some((c) => c.table === 'members' && c.op === 'delete'));
});

test('a real member only leaves the household, profile kept', async () => {
  const db = fake({ members: { id: 'm2', email: 'a@b.com' }, users: { id: 'm2' }, user_member_links: null });
  const r = await removeFromHousehold(db, 'h1', 'm2');
  assert.deepEqual(r, { ok: true, removed: 'household' });
  assert.ok(!db.calls.some((c) => c.table === 'members' && c.op === 'delete'));
  assert.ok(db.calls.some((c) => c.table === 'household_members' && c.op === 'update' && c.payload.status === 'inactive'));
});

test('if the profile cannot be deleted it is still unlinked', async () => {
  const db = fake({ members: { id: 'm3' }, users: null, user_member_links: null }, { deleteError: { message: 'fk' } });
  const r = await removeFromHousehold(db, 'h1', 'm3');
  assert.deepEqual(r, { ok: true, removed: 'household' });
});
