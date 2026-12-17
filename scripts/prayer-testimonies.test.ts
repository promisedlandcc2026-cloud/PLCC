/**
 * Prayer testimonies (Dec 2026).
 * Run: npm run test:prayer-testimonies
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanTestimony, publicName, REVIEW_ROLES, testimonyRow } from '../api/_utils/prayerTestimonies.ts';

describe('testimony text', () => {
  it('is trimmed and capped at 1000 characters', () => {
    assert.equal(cleanTestimony('  God   healed my\r\n\n\n\nmother  '), 'God healed my\n\nmother');
    assert.equal(cleanTestimony('   '), null);
    assert.equal(cleanTestimony('x'.repeat(1200))?.length, 1000);
  });
});

describe('sharing', () => {
  it('a shared testimony waits for a Pastor first', () => {
    const row = testimonyRow({ testimony: 'He answered!', share: true }, 'r1', 'u1');
    assert.equal(row?.status, 'pending');
    assert.equal(row?.share, true);
  });
  it('a private testimony is never reviewed or shown', () => {
    assert.equal(testimonyRow({ testimony: 'Thank you Lord', share: false }, 'r1', 'u1')?.status, null);
  });
  it('no testimony text means nothing to share', () => {
    assert.equal(testimonyRow({ testimony: '', share: true }, 'r1', 'u1'), null);
  });
  it('only Pastors and Super Admins approve', () => {
    assert.deepEqual([...REVIEW_ROLES].sort(), ['PASTOR', 'SUPER_ADMIN']);
  });
});

describe('privacy', () => {
  it('shows first names only, and keeps anonymous requests anonymous', () => {
    assert.equal(publicName({ member_name: 'Grace Namuli', is_anonymous: false }), 'Grace');
    assert.equal(publicName({ member_name: 'Grace Namuli', is_anonymous: true }), 'A PLCC member');
    assert.equal(publicName(null), 'A PLCC member');
  });
  it('keeps testimonies off prayer_requests (the public wall reads that table)', () => {
    const sql = readFileSync('supabase/prayer_testimonies.sql', 'utf8');
    assert.match(sql, /create table if not exists public\.prayer_testimonies/);
    assert.match(sql, /revoke all on public\.prayer_testimonies from anon, authenticated/);
    assert.doesNotMatch(sql, /prayer_requests add column if not exists testimony/);
  });
});
