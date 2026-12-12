/**
 * Ministry Discovery page — reading and saving (Dec 12 2026). Rules for the JSON: ./discovery.ts.
 *
 * Read: any signed-in member who may use departments gets the published page (it is recruitment
 * content written for the whole church) plus the department's leaders with their profile photos.
 * Drafts only go to people with the department's "Customize workspace" right. Writes need that
 * right too, with the same draft/publish conflict protection as the workspace.
 */
import { cleanDiscovery, defaultDiscovery, discoveryForViewer, type DiscoveryConfig } from './discovery.js';
import { UUID, audit, isMissingTable, namesFor } from './common.js';
import { uploadDepartmentImage } from './workspaceStore.js';

export const DISCOVERY_SETUP_MSG = 'The Discovery page needs a one-time database update. Run supabase/migrations/20261212120000_department_discovery.sql in Supabase first.';
type Result = [number, Record<string, unknown>] | null;
const COLS = 'department_id, published, published_version, published_at, published_by, draft, draft_version, draft_updated_at, draft_updated_by';

function missing(error: any): boolean {
  return isMissingTable(error) || String(error?.message || '').includes('department_discovery');
}

async function readRow(admin: any, id: string) {
  const { data, error } = await admin.from('department_discovery').select(COLS).eq('department_id', id).maybeSingle();
  if (error) {
    if (missing(error)) return { ready: false, row: null as any };
    throw error;
  }
  return { ready: true, row: data as any };
}

/** Profile photos are only passed on when they are this project's own public storage files. */
function safeAvatar(url: unknown): string | null {
  if (typeof url !== 'string' || url.length > 600) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.endsWith('.supabase.co') && u.pathname.startsWith('/storage/v1/object/public/') ? u.toString() : null;
  } catch {
    return null;
  }
}

export type DiscoveryPayload = {
  ready: boolean;
  isDefault: boolean;
  canCustomize: boolean;
  config: DiscoveryConfig;
  version: number;
  /** Leaders with their photos (names, roles and titles are public on every department page). */
  leaders: { userId: string; name: string; deptRole: string; title: string | null; avatarUrl: string | null }[];
  draft?: { config: DiscoveryConfig; version: number; updatedAt: string | null; updatedByName: string | null } | null;
  draftVersion?: number;
};

export async function loadDiscovery(
  admin: any,
  id: string,
  canCustomize: boolean,
  leadership: { userId: string; name: string; deptRole: string; title: string | null }[],
): Promise<DiscoveryPayload> {
  const { ready, row } = await readRow(admin, id);
  const saved = row?.published ? cleanDiscovery(row.published, false, id) : null;
  const config = saved || defaultDiscovery();
  const { data: people } = leadership.length ? await admin.from('users').select('id, avatar_url').in('id', leadership.map((l) => l.userId)) : { data: [] };
  const photo = new Map<string, string | null>((people || []).map((p: any) => [p.id, safeAvatar(p.avatar_url)]));
  const out: DiscoveryPayload = {
    ready,
    isDefault: !saved,
    canCustomize,
    config: discoveryForViewer(config, canCustomize),
    version: row?.published_version || 0,
    leaders: leadership.map((l) => ({ userId: l.userId, name: l.name, deptRole: l.deptRole, title: l.title, avatarUrl: photo.get(l.userId) ?? null })),
  };
  if (canCustomize) {
    const draft = row?.draft ? cleanDiscovery(row.draft, false, id) : null;
    const names = row?.draft_updated_by ? await namesFor(admin, [row.draft_updated_by]) : new Map();
    out.draftVersion = row?.draft_version || 0;
    out.draft = draft ? { config: draft, version: row.draft_version, updatedAt: row.draft_updated_at, updatedByName: names.get(row.draft_updated_by)?.name || null } : null;
  }
  return out;
}

const ACTIONS = new Set(['discovery_save_draft', 'discovery_publish', 'discovery_discard_draft', 'discovery_photo_upload']);

export async function handleDiscoveryAction(action: string, ctx: { admin: any; me: string; id: string; body: Record<string, any>; canCustomize: boolean }): Promise<Result> {
  if (!ACTIONS.has(action)) return null;
  const { admin, me, id, body } = ctx;
  if (!ctx.canCustomize) return [403, { ok: false, error: 'You do not have the right to change this department’s Discovery page.' }];
  const setup: Result = [503, { ok: false, setupNeeded: true, error: DISCOVERY_SETUP_MSG }];
  const now = new Date().toISOString();
  const conflict = async (by: string | null): Promise<Result> => {
    const name = by && UUID.test(by) ? (await namesFor(admin, [by])).get(by)?.name : null;
    return [409, { ok: false, conflict: true, error: `${name || 'Someone'} changed this Discovery page while you were editing. Reload to see their changes, or overwrite them with yours.` }];
  };

  try {
    if (action === 'discovery_photo_upload') {
      const r = await uploadDepartmentImage(admin, id, body.dataUrl, body.kind === 'banner' ? 'banner' : 'photo');
      if ('error' in r) return r.setup ? setup : [r.status, { ok: false, error: r.error }];
      await audit(admin, id, me, 'discovery.photo_uploaded', {});
      return [200, { ok: true, path: r.path }];
    }

    const { ready, row } = await readRow(admin, id);
    if (!ready) return setup;
    const draftVersion = row?.draft_version || 0;
    const pubVersion = row?.published_version || 0;
    const force = body.force === true;

    if (action === 'discovery_discard_draft') {
      if (!row?.draft) return [200, { ok: true, draftVersion }];
      const { error } = await admin.from('department_discovery').update({ draft: null, draft_version: draftVersion + 1, draft_updated_at: now, draft_updated_by: me, updated_at: now }).eq('department_id', id);
      if (error) throw error;
      await audit(admin, id, me, 'discovery.draft_discarded', {});
      return [200, { ok: true, draftVersion: draftVersion + 1 }];
    }

    const config = cleanDiscovery(body.config, true, id);
    if (!config) return [400, { ok: false, error: 'This page could not be saved. Check each section (video links must be YouTube, Vimeo, Spotify or Google; every benefit and testimony needs a name).' }];
    if (!force && row?.draft && Number(body.baseDraftVersion ?? 0) !== draftVersion) return conflict(row.draft_updated_by);

    const write = async (patch: Record<string, unknown>, guard: 'draft_version' | 'published_version', expected: number): Promise<Result | null> => {
      if (!row) {
        const { error } = await admin.from('department_discovery').insert({ department_id: id, ...patch });
        if (error) return String(error.code) === '23505' ? conflict(null) : (() => { throw error; })();
        return null;
      }
      let q = admin.from('department_discovery').update(patch).eq('department_id', id);
      if (!force) q = q.eq(guard, expected);
      const { data, error } = await q.select('department_id');
      if (error) throw error;
      return data?.length ? null : conflict(null);
    };

    if (action === 'discovery_save_draft') {
      const fail = await write({ draft: config, draft_version: draftVersion + 1, draft_updated_at: now, draft_updated_by: me, updated_at: now }, 'draft_version', draftVersion);
      if (fail) return fail;
      await audit(admin, id, me, 'discovery.draft_saved', {});
      return [200, { ok: true, draftVersion: draftVersion + 1 }];
    }

    // Publish
    if (!force && Number(body.baseVersion ?? 0) !== pubVersion) return conflict(row?.published_by || null);
    const fail = await write({ published: config, published_version: pubVersion + 1, published_at: now, published_by: me, draft: null, draft_version: draftVersion + 1, draft_updated_at: now, draft_updated_by: me, updated_at: now }, 'published_version', pubVersion);
    if (fail) return fail;
    await audit(admin, id, me, 'discovery.published', { version: pubVersion + 1 });
    return [200, { ok: true, version: pubVersion + 1, draftVersion: draftVersion + 1 }];
  } catch (e) {
    if (missing(e)) return setup;
    throw e;
  }
}
