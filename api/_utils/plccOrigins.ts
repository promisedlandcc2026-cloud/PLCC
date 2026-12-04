/**
 * PLCC ONE suite addresses during the move to plccone.org (Dec 2026).
 *
 * Each address keeps its existing Vercel default until its env var is set in Vercel
 * (and the app redeployed). Then links, emails, hand-offs and pay links switch to it:
 *
 *   VITE_APP_URL         Canaan / PLCC ONE   e.g. https://one.plccone.org
 *   VITE_CHAT_ORIGIN     Ka Link             e.g. https://kalink.plccone.org
 *   VITE_CONNECT_ORIGIN  Tribes              e.g. https://tribes.plccone.org
 *   VITE_TITHE_URL       Firstfruits         e.g. https://give.plccone.org/
 *   VITE_SITE_ORIGIN     Church website      e.g. https://www.plccone.org
 *
 * Works on the server (process.env) and in the browser (vite.config.ts defines these
 * same process.env reads at build time). Values that are not a plain https origin are
 * ignored, so a typo falls back to the working Vercel address.
 *
 * PLCC Sanctum (overflow) is not here: it stays on Render (lib/awcOne.ts SANCTUM_URL).
 */

/** The addresses members use today. Always accepted. */
export const LEGACY_ORIGINS = Object.freeze({
  canaan: 'https://plcc-opal.vercel.app',
  kaLink: 'https://plcc-chat.vercel.app',
  tribes: 'https://plcc-connect.vercel.app',
  firstfruits: 'https://plcc-tithe.vercel.app',
  site: 'https://sanctum-live-nine.vercel.app',
});

/** The plccone.org addresses. Accepted everywhere; used only once switched on by env. */
export const PLCCONE_ORIGINS = Object.freeze({
  canaan: 'https://one.plccone.org',
  kaLink: 'https://kalink.plccone.org',
  tribes: 'https://tribes.plccone.org',
  firstfruits: 'https://give.plccone.org',
  site: 'https://www.plccone.org',
});

function read(get: () => string | undefined): string {
  try {
    return String(get() || '').trim();
  } catch {
    return ''; // browser without a build-time value: `process` is not defined
  }
}

const ORIGIN_RE = /^(https:\/\/[a-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1))(:\d+)?$/i;

/** A clean origin (no path, no trailing slash), or '' when the value is not one. */
export function cleanOrigin(raw: string): string {
  const s = String(raw || '').trim().replace(/\/+$/, '');
  return ORIGIN_RE.test(s) ? s.toLowerCase() : '';
}

function pick(raw: string, fallback: string): string {
  return cleanOrigin(raw) || fallback;
}

// Literal process.env.X reads so Vite's `define` can replace them in the browser build.
export function canaanOrigin(): string {
  return pick(read(() => process.env.VITE_APP_URL), LEGACY_ORIGINS.canaan);
}
export function kaLinkOrigin(): string {
  return pick(read(() => process.env.VITE_CHAT_ORIGIN), LEGACY_ORIGINS.kaLink);
}
export function tribesOrigin(): string {
  return pick(read(() => process.env.VITE_CONNECT_ORIGIN), LEGACY_ORIGINS.tribes);
}
export function firstfruitsOrigin(): string {
  return pick(read(() => process.env.VITE_TITHE_URL), LEGACY_ORIGINS.firstfruits);
}
/** Firstfruits home with the trailing slash the giving links have always used. */
export function firstfruitsUrl(): string {
  return `${firstfruitsOrigin()}/`;
}
export function siteOrigin(): string {
  return pick(read(() => process.env.VITE_SITE_ORIGIN), LEGACY_ORIGINS.site);
}

/** "plcc-opal.vercel.app" style label for on-screen text. */
export function hostOf(origin: string): string {
  return String(origin || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

/**
 * Ka Link addresses allowed to embed Canaan's /ka-link-workspace and receive its messages.
 * Must stay in step with the frame-ancestors header for /ka-link-workspace in vercel.json.
 */
export function kaLinkEmbedOrigins(configured: string = kaLinkOrigin()): string[] {
  const list = [cleanOrigin(configured), LEGACY_ORIGINS.kaLink, PLCCONE_ORIGINS.kaLink].filter(Boolean);
  return [...new Set(list)];
}

/**
 * Where Canaan's workspace may post a message to the Ka Link page around it.
 * - Browser reports the parent (location.ancestorOrigins): that origin only, if allowed; none otherwise.
 * - Browser does not report it (Firefox): each allowed origin. postMessage delivers only to the one
 *   that matches the real parent, so nothing reaches any other site. Never '*'.
 */
export function kaLinkMessageTargets(parentOrigin: string | null | undefined, allowed: string[]): string[] {
  if (parentOrigin === undefined) return [...allowed];
  const parent = cleanOrigin(String(parentOrigin || ''));
  return parent && allowed.includes(parent) ? [parent] : [];
}
