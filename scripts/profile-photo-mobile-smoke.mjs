// Dec 3, 2026: profile photo on phones. Run: node --test scripts/profile-photo-mobile-smoke.mjs
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('profile photo on phones', () => {
  const crop = read('pages/churchProfile/components/ProfileModalCrop.tsx');
  const ctx = read('pages/churchProfile/context/ChurchContext.tsx');
  it('no demo placeholder photo, and unreadable photos say so', () => {
    assert.doesNotMatch(crop, /PASTOR_AVATAR|KEISHA_AVATAR/);
    assert.match(crop, /can’t open that photo type/);
  });
  it('waits for the server and shows errors', () => {
    assert.match(crop, /await updateMemberAvatar\(/);
    assert.match(crop, /role="alert"/);
    assert.match(ctx, /const updateMemberAvatar = async/);
  });
  it('a photo that will not load falls back to initials', () => {
    const av = read('pages/churchProfile/components/AvatarDisplay.tsx');
    assert.match(av, /onError=\{\(\) => setBroken\(true\)\}/);
  });
  it('unlinked accounts can still save a photo', () => {
    const h = read('api/_utils/memberSelfProfileHandler.ts');
    assert.match(h, /!linkedId && req\.method === 'PATCH'/);
  });
});

describe('photo window opened from Edit Profile', () => {
  it('sits above the Edit Profile window (was hidden behind it, screen looked greyed out)', () => {
    const crop = read('pages/churchProfile/components/ProfileModalCrop.tsx');
    const edit = read('pages/churchProfile/components/EditProfileModal.tsx');
    assert.match(crop, /fixed inset-0 z-\[170\]/);
    assert.match(edit, /fixed inset-0 z-\[160\]/);
  });
});
