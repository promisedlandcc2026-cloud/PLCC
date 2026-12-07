/**
 * PLCC ONE — the app launcher. One sign-in (the Vault's) opens every PLCC app.
 *
 * Connect (and PLCC Ark, which Connect serves at /ark) and Ka Link share the Vault's
 * Supabase tenant, so the launcher asks the Vault API for a single-use sign-in token
 * and the app finishes sign-in at its /auth/sso page. Tithe needs no sign-in to give.
 * Sanctum (corporate prayer rooms) runs on its own stack and keeps its own sign-in.
 * The Digital Contribution Book is intentionally not on the launcher.
 */
import { authedFetch } from './authedFetch';
import {
  firstfruitsUrl,
  kaLinkEmbedOrigins,
  kaLinkMessageTargets,
  kaLinkOrigin,
  siteOrigin,
  tribesOrigin,
} from '../api/_utils/plccOrigins';

export type AwcOneAppId = 'chat' | 'vault' | 'connect' | 'sanctum' | 'tithe' | 'ark';

export interface AwcOneApp {
  id: AwcOneAppId;
  name: string;
  /** Short line under the name on the larger tiles. */
  blurb: string;
  icon: string;
  /** Icon height on the phone tile, in px (the artwork has different shapes). */
  iconH: number;
}

const env = import.meta.env;
const trimSlash = (s: string) => s.replace(/\/+$/, '');

// Addresses come from api/_utils/plccOrigins.ts: Vercel defaults, switched by env (VITE_CONNECT_ORIGIN, ...).
export const CONNECT_ORIGIN = tribesOrigin();
/** The church website (Bible reader, sermons, events). */
export const SITE_ORIGIN = siteOrigin();
export const BIBLE_URL = `${SITE_ORIGIN}/bible`;
export const CHURCH_LEADERSHIP_URL = `${SITE_ORIGIN}/leadership`;
export const CHAT_ORIGIN = kaLinkOrigin();

/**
 * Hand control back to the Ka Link call that opened this Canaan workspace.
 * Ka Link may be on plcc-chat.vercel.app or kalink.plccone.org during the move; the message only
 * goes to an allowed Ka Link origin (see kaLinkMessageTargets), never to '*'.
 */
export function returnFromKaLinkWorkspace(): boolean {
  if (window.location.pathname !== '/ka-link-workspace' || window.parent === window) return false;
  const ancestors = window.location.ancestorOrigins;
  const parent = ancestors && typeof ancestors.length === 'number' ? (ancestors[0] ?? null) : undefined;
  const targets = kaLinkMessageTargets(parent, kaLinkEmbedOrigins(CHAT_ORIGIN));
  if (!targets.length) return false;
  for (const origin of targets) {
    window.parent.postMessage({ type: 'plcc-expand-ka-link' }, origin);
  }
  return true;
}
/**
 * PLCC Sanctum = the Ka Link overflow room. Members are moved there automatically from Ka Link,
 * so only moderators get this tile: it opens the Room Schedule, where they open the overflow
 * and watch the counter (Nov 25 2026). Sanctum has its own sign-in for now.
 */
export const SANCTUM_URL = env.VITE_SANCTUM_URL || 'https://plcc-sanctum.onrender.com/dashboard/prayer-rooms';
export const TITHE_URL = firstfruitsUrl();
/** Set VITE_AWC_ONE_SSO=false to open the apps without the sign-on handoff. */
const SSO_ENABLED = env.VITE_AWC_ONE_SSO !== 'false';

/** Shepherd Assist: where members report app problems (with screenshots). Opens the PLCC Help Center. */
export const SHEPHERD_ASSIST_ORIGIN = trimSlash(env.VITE_SHEPHERD_ASSIST_URL || 'https://shepherd-assist.vercel.app');

/**
 * Open Shepherd Assist already signed in: PLCC ONE signs a 2-minute single-use pass that
 * Shepherd Assist verifies at /auth/plcc-one. If no pass can be made, Shepherd Assist shows a try-again message.
 */
export async function shepherdAssistUrl(signedIn: boolean): Promise<string> {
  // Never send members to a password page: Shepherd Assist explains and offers a way back to PLCC ONE.
  const fallback = `${SHEPHERD_ASSIST_ORIGIN}/auth/plcc-one#reason=unavailable`;
  if (!signedIn || !SSO_ENABLED) return fallback;
  try {
    const res = await authedFetch('/api/vault?resource=sso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: 'shepherd' }),
    });
    const body = await res.json().catch(() => null);
    const pass = res.ok && body?.ok ? String(body.pass || '') : '';
    if (!pass) return fallback;
    return `${SHEPHERD_ASSIST_ORIGIN}/auth/plcc-one#${new URLSearchParams({ pass }).toString()}`;
  } catch {
    return fallback;
  }
}

export const AWC_ONE_APPS: AwcOneApp[] = [
  { id: 'chat', name: 'Ka Link', blurb: 'Messages, Prayer & Calls', icon: '/images/awc-one/icon-chat.webp', iconH: 50 },
  { id: 'vault', name: 'PLCC Canaan', blurb: 'Church Administration', icon: '/images/awc-one/icon-vault.webp', iconH: 54 },
  { id: 'connect', name: 'Tribes', blurb: 'Community, Events & Groups', icon: '/images/awc-one/icon-connect.webp', iconH: 46 },
  { id: 'sanctum', name: 'Moderator Control Room', blurb: 'Open overflow · watch room count', icon: '/images/awc-one/icon-chat.webp', iconH: 50 },
  { id: 'tithe', name: 'Firstfruits', blurb: 'Tithe & Offerings', icon: '/images/awc-one/icon-tithe.webp', iconH: 52 },
];

/** Where each app opens when there is no sign-on handoff. */
export function plainAppUrl(id: AwcOneAppId): string {
  switch (id) {
    case 'chat': return `${CHAT_ORIGIN}/community/chat`;
    case 'connect': return `${CONNECT_ORIGIN}/`;
    case 'ark': return `${CONNECT_ORIGIN}/ark/`;
    case 'sanctum': return SANCTUM_URL;
    case 'tithe': return TITHE_URL;
    case 'vault': return '/#/dashboard';
  }
}

function ssoTarget(id: AwcOneAppId): { target: 'connect' | 'chat'; origin: string; next: string } | null {
  if (id === 'connect') return { target: 'connect', origin: CONNECT_ORIGIN, next: '/' };
  if (id === 'ark') return { target: 'connect', origin: CONNECT_ORIGIN, next: '/ark' };
  if (id === 'chat') return { target: 'chat', origin: CHAT_ORIGIN, next: '/community/chat' };
  return null;
}

/**
 * The URL to open an app already signed in. Falls back to the plain URL when the
 * member isn't signed in, signs in by phone only, or the handoff is unavailable.
 */
export async function signedInAppUrl(id: AwcOneAppId, signedIn: boolean, nextPath?: string): Promise<string> {
  const base = ssoTarget(id);
  const sso = base && nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? { ...base, next: nextPath } : base;
  if (!sso || !signedIn || !SSO_ENABLED) return sso && nextPath ? `${sso.origin}${sso.next}` : plainAppUrl(id);
  try {
    const res = await authedFetch('/api/vault?resource=sso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: sso.target }),
    });
    const body = await res.json().catch(() => null);
    const tokenHash = res.ok && body?.ok ? String(body.tokenHash || '') : '';
    if (!tokenHash) return nextPath ? `${sso.origin}${sso.next}` : plainAppUrl(id);
    const hash = new URLSearchParams({ th: tokenHash, next: sso.next }).toString();
    return `${sso.origin}/auth/sso#${hash}`;
  } catch {
    return nextPath ? `${sso.origin}${sso.next}` : plainAppUrl(id);
  }
}

/**
 * Chat lives in Ka Link: Canaan's Chat opens Ka Link signed in (same channels and messages).
 * On by default; set VITE_CHAT_MOVED=false in Vercel (then redeploy) to bring back
 * Canaan's own Chat. The older Canaan chat always stays at /community/chat-classic.
 */
export const CHAT_MOVED = env.VITE_CHAT_MOVED !== 'false';

export function firstNameOf(name?: string | null): string {
  const n = String(name || '').trim();
  if (!n || n.includes('@')) return '';
  return n.split(/\s+/)[0];
}

const PENDING_KEY = 'awc_one_pending_app';

/** A tile tapped before sign-in: open that app right after the member signs in. */
export function rememberPendingApp(id: AwcOneAppId): void {
  try { sessionStorage.setItem(PENDING_KEY, JSON.stringify({ id, at: Date.now() })); } catch { /* private mode */ }
}

export function takePendingApp(): AwcOneAppId | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    if (!raw) return null;
    const { id, at } = JSON.parse(raw) || {};
    // Only honour a tap from the last 15 minutes.
    if (!at || Date.now() - Number(at) > 15 * 60 * 1000) return null;
    return AWC_ONE_APPS.some((a) => a.id === id) ? (id as AwcOneAppId) : null;
  } catch {
    return null;
  }
}
