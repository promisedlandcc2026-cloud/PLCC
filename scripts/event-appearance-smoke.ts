/** Smoke test for Event Appearance (Dec 12 2026). Run: npm run test:event-appearance */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  ARTWORK_SLOTS,
  appearanceForStorage,
  artworkImageStyle,
  cleanAppearance,
  isSafeArtworkUrl,
  lowResolutionNote,
  resolveArtwork,
} from '../api/_utils/eventAppearance';

// Recommended sizes from the brief.
assert.equal(ARTWORK_SLOTS.hero.width, 2400);
assert.equal(ARTWORK_SLOTS.hero.height, 400);
assert.equal(ARTWORK_SLOTS.featured.width, 1200);
assert.equal(ARTWORK_SLOTS.featured.height, 600);

// Default PLCC artwork exists and is used when an event has none.
for (const slot of ['hero', 'featured'] as const) {
  const def = resolveArtwork(null, slot);
  assert.equal(def.isDefault, true);
  assert.ok(existsSync(`public${def.url}`), `default ${slot} artwork file`);
}
const ownUrl = 'https://abc.supabase.co/storage/v1/object/public/event-images/events/appearance/1.jpg';
const own = resolveArtwork({ hero: { url: ownUrl, x: 20, y: 80, zoom: 1.5 }, featured: null }, 'hero');
assert.equal(own.isDefault, false);
assert.equal(own.url, ownUrl);
assert.equal(resolveArtwork({ hero: { url: ownUrl, x: 20, y: 80, zoom: 1.5 }, featured: null }, 'featured').isDefault, true);

// URL safety.
assert.equal(isSafeArtworkUrl(ownUrl), true);
assert.equal(isSafeArtworkUrl('/event-art/plcc-default-hero.svg'), true);
for (const bad of ['javascript:alert(1)', 'data:image/png;base64,AAA', '//evil.com/x.jpg', 'http://insecure.com/a.jpg', 'https://x.com/a b.jpg', '', 5]) {
  assert.equal(isSafeArtworkUrl(bad as any), false, `rejects ${String(bad)}`);
}

// Strict cleaning (saving) rejects junk; lenient (reading) drops it.
assert.equal(cleanAppearance({ hero: { url: 'javascript:x' } }, true), null);
assert.deepEqual(cleanAppearance({ hero: { url: 'javascript:x' } }, false), { hero: null, featured: null });
assert.equal(cleanAppearance({ hero: { url: ownUrl, x: 'abc' } }, true), null);
const clamped = cleanAppearance({ hero: { url: ownUrl, x: 150, y: -4, zoom: 9 }, featured: null }, true)!;
assert.deepEqual([clamped.hero!.x, clamped.hero!.y, clamped.hero!.zoom], [100, 0, 4]);
assert.deepEqual(cleanAppearance(JSON.stringify({ featured: { url: ownUrl } }))!.featured, {
  url: ownUrl, x: 50, y: 50, zoom: 1, width: null, height: null,
});
assert.deepEqual(cleanAppearance(null, true), { hero: null, featured: null });

// Stored as null when the event uses the defaults (so "Remove" restores PLCC artwork).
assert.equal(appearanceForStorage({ hero: null, featured: null }), null);
assert.ok(appearanceForStorage({ hero: null, featured: { url: ownUrl, x: 50, y: 50, zoom: 1 } }));

// Framing style.
assert.deepEqual(artworkImageStyle({ x: 30, y: 70, zoom: 2 }), {
  width: '100%', height: '100%', objectFit: 'cover', objectPosition: '30% 70%', transform: 'scale(2)', transformOrigin: '30% 70%',
});
assert.equal(artworkImageStyle({ x: 50, y: 50, zoom: 1 }).transform, 'none');

// Low-resolution hint.
assert.equal(lowResolutionNote({ width: 2400, height: 400, zoom: 1 }, 'hero'), null);
assert.ok(lowResolutionNote({ width: 800, height: 600, zoom: 1 }, 'hero'));

// Wiring: API saves + returns appearance, forms + pages use it, nothing event-specific is built in.
const core = readFileSync('api/_utils/core.ts', 'utf8');
assert.ok(/'appearance',\n\s*\];\n\s*const out/.test(core), 'pickEventFields allows appearance');
assert.ok(/subResource === 'media-library'/.test(core), 'media library endpoint');
assert.ok(/appearance: artwork\.appearance/.test(core), 'rsvp-config returns appearance');
assert.ok(/appearance: await loadEventAppearance/.test(core), 'RSVP dashboard payload returns appearance');
const overview = readFileSync('pages/events/Overview.tsx', 'utf8');
assert.ok(/<EventAppearanceEditor/.test(overview), 'Create/Edit form has Event Appearance');
assert.ok(/<EventSignupHeader/.test(readFileSync('pages/events/FellowshipCookoutRsvp.tsx', 'utf8')), 'signup page shows artwork');
assert.ok(/slot="hero"/.test(readFileSync('pages/events/CookoutRsvps.tsx', 'utf8')), 'RSVP dashboard shows banner');
for (const f of ['api/_utils/eventAppearance.ts', 'components/events/EventArtwork.tsx', 'components/events/EventAppearanceEditor.tsx']) {
  assert.ok(!/cross ?over/i.test(readFileSync(f, 'utf8')), `${f}: no event hardcoded`);
}
assert.ok(existsSync('supabase/migrations/event_appearance.sql'));

console.log('event-appearance smoke: ok');
