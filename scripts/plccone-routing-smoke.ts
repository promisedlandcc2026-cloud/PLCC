/**
 * plccone.org move — routing smoke (Dec 2026).
 * Vercel addresses stay the default; plccone.org addresses switch on only through env;
 * one.plccone.org opens PLCC ONE; plcc-opal keeps its website redirect; Ka Link workspace
 * messages go only to allowed Ka Link origins; overflow stays on Render.
 * Run: npx tsx scripts/plccone-routing-smoke.ts
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import {
  LEGACY_ORIGINS,
  PLCCONE_ORIGINS,
  canaanOrigin,
  cleanOrigin,
  firstfruitsUrl,
  kaLinkEmbedOrigins,
  kaLinkMessageTargets,
  kaLinkOrigin,
  siteOrigin,
  tribesOrigin,
} from '../api/_utils/plccOrigins';
import { buildTitheRsvpPayUrl, rsvpReturnUrl } from '../api/_utils/rsvpGiftPayment';
import { eventApprovalDeepLink } from '../api/_utils/eventApprovalLogic';
import { isAllowedOgImageSourceUrl } from '../api/_utils/whatsappOgImage';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
let failures = 0;
function assert(cond: unknown, label: string, detail?: unknown) {
  if (cond) console.log(`  OK: ${label}`);
  else {
    failures++;
    console.error(`  FAIL: ${label}`, detail ?? '');
  }
}

const ENV_KEYS = ['VITE_APP_URL', 'VITE_CHAT_ORIGIN', 'VITE_CONNECT_ORIGIN', 'VITE_TITHE_URL', 'VITE_SITE_ORIGIN', 'VAULT_PUBLIC_ORIGIN'];
for (const k of ENV_KEYS) delete process.env[k];

console.log('plccone routing smoke');

// 1. Defaults: the Vercel addresses members use today.
assert(canaanOrigin() === LEGACY_ORIGINS.canaan, 'Canaan default = plcc-opal.vercel.app');
assert(kaLinkOrigin() === LEGACY_ORIGINS.kaLink, 'Ka Link default = plcc-chat.vercel.app');
assert(tribesOrigin() === LEGACY_ORIGINS.tribes, 'Tribes default = plcc-connect.vercel.app');
assert(firstfruitsUrl() === 'https://plcc-tithe.vercel.app/', 'Firstfruits default = plcc-tithe.vercel.app/');
assert(siteOrigin() === LEGACY_ORIGINS.site, 'website default = sanctum-live-nine.vercel.app');
assert(rsvpReturnUrl('', 'ev1', 'r1') === 'https://plcc-opal.vercel.app/#/events/ev1/rsvp?r=r1', 'RSVP return link default');
assert(eventApprovalDeepLink() === 'https://plcc-opal.vercel.app/#/events/overview?pending=1', 'event approval email link default');
const payDefault = new URL(buildTitheRsvpPayUrl({ registrationId: 'r1', amount: 40, fund: 'F', name: 'A', email: '', phone: '', returnUrl: rsvpReturnUrl('', 'ev1', 'r1') } as any));
assert(payDefault.origin === LEGACY_ORIGINS.firstfruits, 'RSVP pay link goes to Firstfruits Vercel address', payDefault.href);

// 2. Switch on by env (what setting the Vercel env vars does).
process.env.VITE_APP_URL = 'https://one.plccone.org/';
process.env.VITE_CHAT_ORIGIN = 'https://kalink.plccone.org';
process.env.VITE_CONNECT_ORIGIN = 'https://tribes.plccone.org';
process.env.VITE_TITHE_URL = 'https://give.plccone.org/';
process.env.VITE_SITE_ORIGIN = 'https://www.plccone.org';
assert(canaanOrigin() === PLCCONE_ORIGINS.canaan, 'Canaan switches with VITE_APP_URL');
assert(kaLinkOrigin() === PLCCONE_ORIGINS.kaLink, 'Ka Link switches with VITE_CHAT_ORIGIN');
assert(tribesOrigin() === PLCCONE_ORIGINS.tribes, 'Tribes switches with VITE_CONNECT_ORIGIN');
assert(firstfruitsUrl() === 'https://give.plccone.org/', 'Firstfruits switches with VITE_TITHE_URL');
assert(siteOrigin() === PLCCONE_ORIGINS.site, 'website switches with VITE_SITE_ORIGIN');
assert(rsvpReturnUrl('', 'ev1', 'r1').startsWith('https://one.plccone.org/#/'), 'RSVP return link follows env');
assert(rsvpReturnUrl('https://plcc-opal.vercel.app', 'ev1', 'r1').startsWith('https://plcc-opal.vercel.app/#/'), 'explicit request origin still wins');

// 3. Bad values fall back to the working address.
for (const bad of ['https://one.plccone.org/login', 'javascript:alert(1)', 'http://one.plccone.org', 'one.plccone.org', 'https://evil.example/x?y']) {
  process.env.VITE_APP_URL = bad;
  assert(canaanOrigin() === LEGACY_ORIGINS.canaan, `ignored bad VITE_APP_URL ${JSON.stringify(bad)}`);
}
assert(cleanOrigin('http://localhost:3003') === 'http://localhost:3003', 'local dev origin allowed');
for (const k of ENV_KEYS) delete process.env[k];

// 4. Ka Link workspace "expand" message: strict origins, both addresses.
const allowed = kaLinkEmbedOrigins();
assert(allowed.includes(LEGACY_ORIGINS.kaLink) && allowed.includes(PLCCONE_ORIGINS.kaLink), 'both Ka Link addresses allowed');
assert(JSON.stringify(kaLinkMessageTargets('https://plcc-chat.vercel.app', allowed)) === '["https://plcc-chat.vercel.app"]', 'parent on Vercel address → that origin only');
assert(JSON.stringify(kaLinkMessageTargets('https://kalink.plccone.org', allowed)) === '["https://kalink.plccone.org"]', 'parent on kalink.plccone.org → that origin only');
assert(kaLinkMessageTargets('https://evil.example', allowed).length === 0, 'unknown parent → no message');
assert(kaLinkMessageTargets(null, allowed).length === 0, 'opaque parent → no message');
assert(kaLinkMessageTargets(undefined, allowed).length === allowed.length && !allowed.includes('*'), 'no ancestorOrigins → allowed list only, never *');
const csp = (JSON.parse(read('vercel.json')).headers as any[]).find((h) => h.source === '/ka-link-workspace')
  .headers.find((h: any) => h.key === 'Content-Security-Policy').value as string;
for (const o of allowed) assert(csp.split(/\s+/).includes(o), `frame-ancestors lists ${o}`);
assert(/kaLinkMessageTargets\(/.test(read('lib/awcOne.ts')) && !/postMessage\([^)]*'\*'/.test(read('lib/awcOne.ts')), 'awcOne uses strict targets');

// 5. index.html: one.plccone.org opens PLCC ONE; plcc-opal keeps the website redirect.
const html = read('index.html');
const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
function bareVisit(hostname: string, opts: { hash?: string; search?: string; pathname?: string; standalone?: boolean; site?: string } = {}) {
  let to: string | null = null;
  const location = { hostname, pathname: opts.pathname ?? '/', hash: opts.hash ?? '', search: opts.search ?? '', replace: (u: string) => { to = u; } };
  const code = script.replace("'%VITE_SITE_ORIGIN%'", JSON.stringify(opts.site ?? '%VITE_SITE_ORIGIN%'));
  runInNewContext(code, { window: { location, matchMedia: () => ({ matches: !!opts.standalone }) } });
  return to;
}
assert(bareVisit('one.plccone.org') === null, 'one.plccone.org bare visit stays on PLCC ONE');
assert(bareVisit('plcc-opal.vercel.app') === 'https://sanctum-live-nine.vercel.app/', 'plcc-opal bare visit → website (unchanged)');
assert(bareVisit('plcc-opal.vercel.app', { site: 'https://www.plccone.org' }) === 'https://www.plccone.org/', 'plcc-opal → VITE_SITE_ORIGIN when set');
assert(bareVisit('plcc-opal.vercel.app', { site: 'javascript:alert(1)' }) === 'https://sanctum-live-nine.vercel.app/', 'bad website value ignored');
assert(bareVisit('plcc-opal.vercel.app', { hash: '#/login' }) === null, 'plcc-opal /#/login stays (member login links)');
assert(bareVisit('plcc-opal.vercel.app', { search: '?code=abc' }) === null, 'plcc-opal sign-in return (?code) stays');
assert(bareVisit('plcc-opal.vercel.app', { hash: '#access_token=x' }) === null, 'plcc-opal token hash stays');
assert(bareVisit('plcc-opal.vercel.app', { standalone: true }) === null, 'installed app stays');
assert(bareVisit('plcc-opal.vercel.app', { pathname: '/ka-link-workspace' }) === null, 'Ka Link workspace stays');

// 6. Share-preview images: both Canaan addresses accepted.
assert(isAllowedOgImageSourceUrl('https://plcc-opal.vercel.app/images/a.png', 'https://x.vercel.app'), 'og image from plcc-opal allowed');
assert(isAllowedOgImageSourceUrl('https://one.plccone.org/images/a.png', 'https://x.vercel.app'), 'og image from one.plccone.org allowed');
assert(!isAllowedOgImageSourceUrl('https://evil.example/a.png', 'https://x.vercel.app'), 'og image from other site refused');

// 7. Overflow stays on Render; no plccone address is hard-wired outside plccOrigins/allowlists.
assert(/SANCTUM_URL = env\.VITE_SANCTUM_URL \|\| 'https:\/\/plcc-sanctum\.onrender\.com\/dashboard\/prayer-rooms'/.test(read('lib/awcOne.ts')), 'overflow (Sanctum) still on Render');
const files = [
  'api/_handlers/report.ts', 'api/_utils/askAdminPrompt.ts', 'api/_utils/celebrations.ts', 'api/_utils/chatCards.ts', 'api/_utils/chatLive.ts',
  'api/_utils/core.ts', 'api/_utils/eventApprovalLogic.ts', 'api/_utils/intercessors.ts', 'api/_utils/pastorsOffice/website.ts',
  'api/_utils/rsvpGiftPayment.ts', 'api/_utils/shareFlyersHandler.ts', 'api/_utils/storeOrderNotify.ts', 'api/_utils/titheRsvpSync.ts',
  'api/share-flyer.ts', 'api/share-huddle-image.ts', 'api/share-huddle.ts', 'api/share-rsvp.ts', 'lib/awcOne.ts', 'lib/fundraiserMath.ts',
  'lib/fundraiserPdf.ts', 'lib/simpleNav.tsx', 'pages/events/ArkScores.tsx', 'pages/events/FlyerShare.tsx', 'pages/events/CookoutRsvps.tsx',
  'pages/giving/GivingForm.tsx', 'pages/giving/GivingFormUrl.tsx', 'pages/help/MemberSetupGuide.tsx', 'pages/community/OpenAwcChat.tsx',
];
for (const f of files) {
  const hard = read(f).match(/https:\/\/[a-z]+\.plccone\.org/g);
  assert(!hard, `${f}: no hard-wired plccone.org address`, hard);
}

if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log('\nAll plccone routing checks passed');
