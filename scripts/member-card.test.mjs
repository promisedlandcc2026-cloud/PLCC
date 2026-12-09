import { test } from 'node:test';
import assert from 'node:assert/strict';
import cardMod from '../api/_utils/memberCard.ts';
const { buildMemberCard } = cardMod;

const id = '11111111-2222-3333-4444-555555555555';

test('public fields only, never email or phone', () => {
  const card = buildMemberCard({
    viewerId: 'x',
    user: { id, name: 'Grace Rukundo', email: 'g@x.com', phone: '+256', role: 'PASTOR', title: 'Senior Pastor', avatar_url: 'https://a/b.jpg' },
    member: { id, bio: '  Loves   prayer ', joined_on: '2019-03-01T00:00:00Z', phone: '+256', birthday: '1980-01-01', cover_url: 'javascript:alert(1)' },
    departments: [{ name: 'Intercessors', dept_role: 'head' }, { name: 'intercessors' }],
    ministries: [{ name: 'Choir' }],
  });
  assert.equal(card.name, 'Grace Rukundo');
  assert.equal(card.badge, 'Pastor');
  assert.equal(card.bio, 'Loves prayer');
  assert.equal(card.joinedOn, '2019-03-01');
  assert.equal(card.coverUrl, null);
  assert.deepEqual(card.departments, [{ name: 'Intercessors', role: 'Head' }]);
  assert.deepEqual(card.ministries, ['Choir']);
  const json = JSON.stringify(card);
  assert.ok(!json.includes('g@x.com') && !json.includes('+256') && !json.includes('1980'));
});

test('hidden and developer badges never show on the card', () => {
  const a = buildMemberCard({ viewerId: id, user: { id, name: 'S', role: 'SUPER_ADMIN', email: 'ksheevon@gmail.com' }, member: null, departments: [], ministries: [] });
  assert.equal(a.badge, null);
  assert.equal(a.isSelf, true);
});

test('bad id → null', () => {
  assert.equal(buildMemberCard({ viewerId: 'x', user: { id: 'nope' }, member: null, departments: [], ministries: [] }), null);
});
