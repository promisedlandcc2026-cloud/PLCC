import assert from 'node:assert/strict';

const module = await import('../api/_utils/kaLinkProfileAvatars.ts');
const { loadKaLinkProfileAvatars } = module.default ?? module;
const linked = '00000000-0000-4000-8000-000000000001';
const fallback = '00000000-0000-4000-8000-000000000002';
const member = '00000000-0000-4000-8000-000000000003';
const records = {
  user_member_links: [
    { user_id: linked, member_id: member, status: 'verified' },
    { user_id: fallback, member_id: member, status: 'pending' },
  ],
  members: [{ id: member, email: 'different@example.test', avatar_url: 'https://example.test/canaan.png' }],
  users: [
    { id: linked, avatar_url: 'https://example.test/stale.png' },
    { id: fallback, avatar_url: 'https://example.test/account.png' },
  ],
};
const supabase = {
  from(table) {
    let data = records[table];
    assert.ok(data, table);
    const query = {
      select: () => query,
      in(field, values) { data = data.filter((row) => values.includes(row[field])); return query; },
      eq(field, value) { data = data.filter((row) => row[field] === value); return query; },
      then(resolve) { resolve({ data }); },
    };
    return query;
  },
};
assert.deepEqual(await loadKaLinkProfileAvatars(supabase, [linked, fallback]), [
  { identity: linked, url: 'https://example.test/canaan.png' },
  { identity: fallback, url: 'https://example.test/account.png' },
]);
console.log('Ka Link uses the verified Canaan member photo and preserves the account fallback.');
