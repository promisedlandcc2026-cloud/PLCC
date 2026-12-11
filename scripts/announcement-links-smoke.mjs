// Announcement buttons and tappable links (Dec 11 2026). Run: npx tsx scripts/announcement-links-smoke.mjs
import assert from 'node:assert/strict';
const mod = await import('../lib/announcementLink.ts');
const { cleanAnnouncementLink, rsvpLinkFor, splitLinks } = mod.default ?? mod;
const O = 'https://one.plccone.org';
const ok = (u, l) => cleanAnnouncementLink(u, l, { canaanOrigin: O });

assert.deepEqual(ok('', 'x'), { ok: true, value: null }, 'empty → no button');
assert.equal(ok('https://kalink.plccone.org', '').value.label, 'Open link', 'default label');
assert.equal(ok('www.plccone.org/give', 'Give').value.url, 'https://www.plccone.org/give', 'adds https://');
assert.equal(ok('#/events/abc/rsvp', 'RSVP').value.url, `${O}/#/events/abc/rsvp`, 'in-app path → full address');
assert.equal(ok('tel:+256780914274', 'Call us').ok, true);
assert.equal(ok('javascript:alert(1)', 'x').ok, false, 'no scripts');
assert.equal(ok('not a link', 'x').ok, false);
assert.equal(ok('https://x.org', 'A very long label that keeps going and going on').value.label.length <= 40, true);
assert.equal(rsvpLinkFor(O, '27b1dc15-8a93-406f-8062-ff1d7073a5e9'), `${O}/#/events/27b1dc15-8a93-406f-8062-ff1d7073a5e9/rsvp`);

const parts = splitLinks('Sign up at https://one.plccone.org/#/events/x/rsvp. Or www.plccone.org!');
assert.deepEqual(parts.filter((p) => p.href).map((p) => p.href), ['https://one.plccone.org/#/events/x/rsvp', 'https://www.plccone.org'], 'links found, trailing punctuation left out');
assert.equal(parts.map((p) => p.text).join(''), 'Sign up at https://one.plccone.org/#/events/x/rsvp. Or www.plccone.org!', 'text unchanged');
console.log('Announcement links: buttons, safe links and tappable addresses passed.');
