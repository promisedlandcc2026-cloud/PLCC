/**
 * Department Workspaces — reading and saving (Dec 12 2026). Rules for the JSON: ./workspace.ts.
 *
 * Every action checks rights on the server: "Customize workspace" (department right) for layout,
 * design, drafts, publishing, history and templates; a widget's own edit audience for in-place
 * content changes (checklist ticks, text). Drafts and history are only ever sent to customizers;
 * everyone else receives the published workspace with restricted widgets already removed.
 */
import { randomUUID } from 'node:crypto';
import {
  BUILT_IN_TEMPLATES,
  WORKSPACE_LIMITS,
  canEditWidget,
  cleanWorkspace,
  defaultWorkspace,
  findWidget,
  patchWidgetContent,
  templateFrom,
  withFreshIds,
  workspaceForViewer,
  type WorkspaceConfig,
  type WorkspaceViewer,
} from './workspace.js';
import { UUID, audit, isMissingTable, namesFor } from './common.js';

export const WORKSPACE_SETUP_MSG = 'Department workspaces need a one-time database update. Run supabase/migrations/20261212090000_department_workspaces.sql in Supabase first.';
export const BANNER_BUCKET = 'department-banners';
const REVISIONS_KEPT = 40;

type Result = [number, Record<string, unknown>] | null;
type Row = {
  department_id: string;
  published: unknown;
  published_version: number;
  published_at: string | null;
  published_by: string | null;
  draft: unknown;
  draft_version: number;
  draft_updated_at: string | null;
  draft_updated_by: string | null;
};
const COLS = 'department_id, published, published_version, published_at, published_by, draft, draft_version, draft_updated_at, draft_updated_by';

function missing(error: any): boolean {
  return isMissingTable(error) || String(error?.message || '').includes('department_workspace');
}

async function readRow(admin: any, id: string): Promise<{ ready: boolean; row: Row | null }> {
  const { data, error } = await admin.from('department_workspaces').select(COLS).eq('department_id', id).maybeSingle();
  if (error) {
    if (missing(error)) return { ready: false, row: null };
    throw error;
  }
  return { ready: true, row: (data as Row) || null };
}

/** The published workspace (or the automatic default), lenient-cleaned. */
function publishedOf(row: Row | null, id: string, sidebar: unknown): { config: WorkspaceConfig; isDefault: boolean } {
  const saved = row?.published ? cleanWorkspace(row.published, false, id) : null;
  return saved ? { config: saved, isDefault: false } : { config: defaultWorkspace(sidebar), isDefault: true };
}

export type WorkspacePayload = {
  ready: boolean;
  isDefault: boolean;
  canCustomize: boolean;
  config: WorkspaceConfig;
  version: number;
  publishedAt: string | null;
  publishedByName: string | null;
  /** Only for customizers. */
  draft?: { config: WorkspaceConfig; version: number; updatedAt: string | null; updatedByName: string | null } | null;
  draftVersion?: number;
};

/** What the department page receives. */
export async function loadWorkspace(admin: any, id: string, viewer: WorkspaceViewer, sidebar: unknown): Promise<WorkspacePayload> {
  const { ready, row } = await readRow(admin, id);
  const { config, isDefault } = publishedOf(row, id, sidebar);
  const shown = workspaceForViewer(config, viewer);
  const out: WorkspacePayload = {
    ready,
    isDefault,
    canCustomize: viewer.canCustomize,
    config: shown,
    version: row?.published_version || 0,
    publishedAt: row?.published_at || null,
    publishedByName: null,
  };
  if (viewer.canCustomize) {
    const names = await namesFor(admin, [row?.published_by || '', row?.draft_updated_by || ''].filter(Boolean));
    out.publishedByName = row?.published_by ? names.get(row.published_by)?.name || null : null;
    const draft = row?.draft ? cleanWorkspace(row.draft, false, id) : null;
    out.draftVersion = row?.draft_version || 0;
    out.draft = draft
      ? { config: draft, version: row!.draft_version, updatedAt: row!.draft_updated_at, updatedByName: row?.draft_updated_by ? names.get(row.draft_updated_by)?.name || null : null }
      : null;
  }
  return out;
}

export type WorkspaceCtx = {
  admin: any;
  me: string;
  id: string;
  body: Record<string, any>;
  viewer: WorkspaceViewer;
  /** Church admins (structure) may apply templates to other departments. */
  isStructureAdmin: boolean;
  sidebar: unknown;
  active: boolean;
};

const ACTIONS = new Set([
  'workspace_save_draft',
  'workspace_discard_draft',
  'workspace_publish',
  'workspace_revisions',
  'workspace_revision_get',
  'workspace_widget_update',
  'workspace_templates',
  'workspace_template_get',
  'workspace_template_save',
  'workspace_template_delete',
  'workspace_template_apply_many',
  'workspace_copy_from',
  'workspace_banner_upload',
]);

function conflict(what: string, byName: string | null, at: string | null): Result {
  const when = at ? new Date(at).toLocaleString('en-GB', { timeZone: 'Africa/Kampala', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  return [409, { ok: false, conflict: true, error: `${byName || 'Someone'} changed this ${what}${when ? ` (${when})` : ''} while you were editing. Reload to see their changes, or overwrite them with yours.` }];
}

export async function handleWorkspaceAction(action: string, ctx: WorkspaceCtx): Promise<Result> {
  if (!ACTIONS.has(action)) return null;
  const { admin, me, id, body, viewer } = ctx;
  const now = new Date().toISOString();
  const needCustomize = (): Result => (viewer.canCustomize ? null : [403, { ok: false, error: 'You do not have the right to customize this workspace.' }]);
  const setup: Result = [503, { ok: false, setupNeeded: true, error: WORKSPACE_SETUP_MSG }];

  try {
    // ---- In-place content changes (checklists, text, links, verse) by the widget's editors.
    if (action === 'workspace_widget_update') {
      const widgetId = String(body.widgetId || '');
      const { ready, row } = await readRow(admin, id);
      if (!ready) return setup;
      const { config } = publishedOf(row, id, ctx.sidebar);
      const w = findWidget(config, widgetId);
      if (!w) return [404, { ok: false, error: 'That card is no longer on the workspace. Reload the page.' }];
      if (!canEditWidget(w, viewer)) return [403, { ok: false, error: 'You cannot change this card.' }];
      const next = patchWidgetContent(config, widgetId, body.patch);
      if (!next) return [400, { ok: false, error: 'That change could not be saved. Check the text and links (links must start with https://).' }];
      const version = row?.published_version || 0;
      if (body.baseVersion !== undefined && Number(body.baseVersion) !== version) return conflict('card', null, row?.published_at || null);
      // Keep an open draft in step, so publishing it later does not undo this change.
      let draft = row?.draft ? cleanWorkspace(row.draft, false, id) : null;
      if (draft && findWidget(draft, widgetId)) draft = patchWidgetContent(draft, widgetId, body.patch) || draft;
      const patch: Record<string, unknown> = { published: next, published_version: version + 1, updated_at: now };
      if (draft && row?.draft) Object.assign(patch, { draft, draft_version: (row.draft_version || 0) + 1 });
      if (!row) {
        const { error } = await admin.from('department_workspaces').insert({ department_id: id, ...patch, published_at: now, published_by: me });
        if (error) {
          if (String(error.code) === '23505') return conflict('card', null, null);
          throw error;
        }
      } else {
        const { data, error } = await admin.from('department_workspaces').update(patch).eq('department_id', id).eq('published_version', version).select('department_id');
        if (error) throw error;
        if (!data?.length) return conflict('card', null, null);
      }
      await audit(admin, id, me, 'workspace.content_updated', { widget: w.title || w.type });
      return [200, { ok: true, version: version + 1 }];
    }

    // ---- Everything below needs the Customize right.
    const deny = needCustomize();
    if (deny) return deny;

    if (action === 'workspace_save_draft' || action === 'workspace_publish') {
      const config = cleanWorkspace(body.config, true, id);
      if (!config) return [400, { ok: false, error: 'This workspace could not be saved. Check each card’s settings (links must start with https://; embeds must be YouTube, Vimeo, Spotify or Google).' }];
      const { ready, row } = await readRow(admin, id);
      if (!ready) return setup;
      const force = body.force === true;
      const names = async (uid: string | null | undefined) => (uid ? (await namesFor(admin, [uid])).get(uid)?.name || null : null);
      const draftVersion = row?.draft_version || 0;
      const pubVersion = row?.published_version || 0;
      if (!force && Number(body.baseDraftVersion ?? 0) !== draftVersion && row?.draft) {
        return conflict('workspace draft', await names(row.draft_updated_by), row.draft_updated_at);
      }
      if (action === 'workspace_save_draft') {
        const patch = { draft: config, draft_version: draftVersion + 1, draft_updated_at: now, draft_updated_by: me, updated_at: now };
        if (!row) {
          const { error } = await admin.from('department_workspaces').insert({ department_id: id, ...patch });
          if (error) {
            if (String(error.code) === '23505') return conflict('workspace', null, null);
            throw error;
          }
        } else {
          let q = admin.from('department_workspaces').update(patch).eq('department_id', id);
          if (!force) q = q.eq('draft_version', draftVersion);
          const { data, error } = await q.select('department_id');
          if (error) throw error;
          if (!data?.length) return conflict('workspace draft', null, null);
        }
        await audit(admin, id, me, 'workspace.draft_saved', {});
        return [200, { ok: true, draftVersion: draftVersion + 1 }];
      }
      // Publish.
      if (!force && Number(body.baseVersion ?? 0) !== pubVersion) {
        return conflict('workspace', await names(row?.published_by), row?.published_at || null);
      }
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';
      const patch = { published: config, published_version: pubVersion + 1, published_at: now, published_by: me, draft: null, draft_version: draftVersion + 1, draft_updated_at: now, draft_updated_by: me, updated_at: now };
      if (!row) {
        const { error } = await admin.from('department_workspaces').insert({ department_id: id, ...patch });
        if (error) {
          if (String(error.code) === '23505') return conflict('workspace', null, null);
          throw error;
        }
      } else {
        let q = admin.from('department_workspaces').update(patch).eq('department_id', id);
        if (!force) q = q.eq('published_version', pubVersion);
        const { data, error } = await q.select('department_id');
        if (error) throw error;
        if (!data?.length) return conflict('workspace', null, null);
      }
      await admin.from('department_workspace_revisions').insert({ department_id: id, version: pubVersion + 1, config, note: note || null, created_by: me });
      // Keep the most recent revisions only.
      const { data: old } = await admin.from('department_workspace_revisions').select('id').eq('department_id', id).order('created_at', { ascending: false }).range(REVISIONS_KEPT, REVISIONS_KEPT + 50);
      if (old?.length) await admin.from('department_workspace_revisions').delete().in('id', old.map((r: any) => r.id));
      await audit(admin, id, me, 'workspace.published', { version: pubVersion + 1, widgets: config.sections.reduce((n, s) => n + s.widgets.length, 0), note: note || undefined });
      return [200, { ok: true, version: pubVersion + 1, draftVersion: draftVersion + 1 }];
    }

    if (action === 'workspace_discard_draft') {
      const { ready, row } = await readRow(admin, id);
      if (!ready) return setup;
      if (!row?.draft) return [200, { ok: true, draftVersion: row?.draft_version || 0 }];
      const { error } = await admin.from('department_workspaces').update({ draft: null, draft_version: row.draft_version + 1, draft_updated_at: now, draft_updated_by: me, updated_at: now }).eq('department_id', id);
      if (error) throw error;
      await audit(admin, id, me, 'workspace.draft_discarded', {});
      return [200, { ok: true, draftVersion: row.draft_version + 1 }];
    }

    if (action === 'workspace_revisions') {
      const { data, error } = await admin.from('department_workspace_revisions').select('id, version, note, created_by, created_at').eq('department_id', id).order('created_at', { ascending: false }).limit(REVISIONS_KEPT);
      if (error) return missing(error) ? setup : (() => { throw error; })();
      const names = await namesFor(admin, (data || []).map((r: any) => r.created_by));
      return [200, { ok: true, revisions: (data || []).map((r: any) => ({ id: r.id, version: r.version, note: r.note || '', at: r.created_at, byName: names.get(r.created_by)?.name || 'Someone' })) }];
    }

    if (action === 'workspace_revision_get') {
      const revId = String(body.revisionId || '');
      if (!UUID.test(revId)) return [400, { ok: false, error: 'Choose a version.' }];
      // Only this department's own history.
      const { data, error } = await admin.from('department_workspace_revisions').select('config, version').eq('id', revId).eq('department_id', id).maybeSingle();
      if (error) return missing(error) ? setup : (() => { throw error; })();
      const config = data ? cleanWorkspace(data.config, false, id) : null;
      if (!config) return [404, { ok: false, error: 'That version is no longer available.' }];
      return [200, { ok: true, config, version: data.version }];
    }

    if (action === 'workspace_templates') {
      const { data, error } = await admin.from('department_workspace_templates').select('id, name, description, created_by, created_at, source_department_id').order('created_at', { ascending: false }).limit(60);
      if (error && !missing(error)) throw error;
      const names = await namesFor(admin, (data || []).map((t: any) => t.created_by));
      const { data: depts } = await admin.from('departments').select('id, name').eq('is_active', true).neq('id', id).order('sort_order');
      return [200, {
        ok: true,
        ready: !error,
        builtIn: BUILT_IN_TEMPLATES.map((t) => ({ key: t.key, name: t.name, description: t.description })),
        saved: (data || []).map((t: any) => ({ id: t.id, name: t.name, description: t.description || '', byName: names.get(t.created_by)?.name || 'Someone', at: t.created_at, mine: t.created_by === me })),
        departments: (depts || []).map((d: any) => ({ id: d.id, name: d.name })),
        canApplyElsewhere: ctx.isStructureAdmin,
      }];
    }

    if (action === 'workspace_template_get') {
      const key = String(body.key || '');
      // This department's own default (built from its profile and its old sidebar).
      if (key === 'default') return [200, { ok: true, config: defaultWorkspace(ctx.sidebar) }];
      const builtIn = BUILT_IN_TEMPLATES.find((t) => t.key === key);
      if (builtIn) return [200, { ok: true, config: withFreshIds(builtIn.build()) }];
      if (!UUID.test(key)) return [400, { ok: false, error: 'Choose a template.' }];
      const { data, error } = await admin.from('department_workspace_templates').select('config').eq('id', key).maybeSingle();
      if (error) return missing(error) ? setup : (() => { throw error; })();
      const config = data ? cleanWorkspace(data.config, false) : null;
      if (!config) return [404, { ok: false, error: 'That template is no longer available.' }];
      return [200, { ok: true, config: withFreshIds(templateFrom(config)) }];
    }

    if (action === 'workspace_template_save') {
      const name = String(body.name || '').trim().replace(/\s+/g, ' ');
      const description = String(body.description || '').trim().slice(0, WORKSPACE_LIMITS.templateDescription);
      if (name.length < 2 || name.length > WORKSPACE_LIMITS.templateName) return [400, { ok: false, error: 'Give the template a name (2–60 characters).' }];
      const config = cleanWorkspace(body.config, true, id);
      if (!config) return [400, { ok: false, error: 'This layout could not be saved as a template.' }];
      const { data, error } = await admin.from('department_workspace_templates').insert({ name, description: description || null, config: templateFrom(config), source_department_id: id, created_by: me }).select('id').single();
      if (error) return missing(error) ? setup : (() => { throw error; })();
      await audit(admin, id, me, 'workspace.template_saved', { name });
      return [200, { ok: true, id: data.id }];
    }

    if (action === 'workspace_template_delete') {
      const key = String(body.key || '');
      if (!UUID.test(key)) return [400, { ok: false, error: 'Choose a template.' }];
      const { data, error } = await admin.from('department_workspace_templates').select('id, name, created_by').eq('id', key).maybeSingle();
      if (error) return missing(error) ? setup : (() => { throw error; })();
      if (!data) return [404, { ok: false, error: 'That template is already gone.' }];
      if (data.created_by !== me && !ctx.isStructureAdmin) return [403, { ok: false, error: 'Only the person who saved a template, or an admin, can delete it.' }];
      const { error: dErr } = await admin.from('department_workspace_templates').delete().eq('id', key);
      if (dErr) throw dErr;
      await audit(admin, id, me, 'workspace.template_deleted', { name: data.name });
      return [200, { ok: true }];
    }

    // Church admins: put a template into other departments' drafts (they review and publish).
    if (action === 'workspace_template_apply_many') {
      if (!ctx.isStructureAdmin) return [403, { ok: false, error: 'Only a church admin can apply a template to other departments.' }];
      const targets: string[] = Array.isArray(body.departmentIds) ? [...new Set<string>(body.departmentIds.filter((x: unknown) => typeof x === 'string' && UUID.test(x)))].slice(0, 60) : [];
      if (!targets.length) return [400, { ok: false, error: 'Choose at least one department.' }];
      const source = cleanWorkspace(body.config, true);
      if (!source) return [400, { ok: false, error: 'This layout could not be applied.' }];
      const template = templateFrom(source);
      const { data: rows, error } = await admin.from('department_workspaces').select('department_id, draft').in('department_id', targets);
      if (error) return missing(error) ? setup : (() => { throw error; })();
      const busy = new Set((rows || []).filter((r: any) => r.draft).map((r: any) => r.department_id));
      const { data: depts } = await admin.from('departments').select('id, name').in('id', targets);
      const applied: string[] = [];
      const skipped: string[] = [];
      for (const d of depts || []) {
        if (busy.has(d.id)) { skipped.push(d.name); continue; }
        const draft = withFreshIds(template);
        const exists = (rows || []).some((r: any) => r.department_id === d.id);
        const patch = { draft, draft_updated_at: now, draft_updated_by: me, updated_at: now };
        const { error: wErr } = exists
          ? await admin.from('department_workspaces').update(patch).eq('department_id', d.id).is('draft', null)
          : await admin.from('department_workspaces').insert({ department_id: d.id, ...patch, draft_version: 1 });
        if (wErr) { skipped.push(d.name); continue; }
        applied.push(d.name);
        await audit(admin, d.id, me, 'workspace.template_applied', { from: id });
      }
      return [200, { ok: true, applied, skipped }];
    }

    // Start from another department's layout: only what any member could see there, with no permissions.
    if (action === 'workspace_copy_from') {
      const sourceId = String(body.sourceId || '');
      if (!UUID.test(sourceId) || sourceId === id) return [400, { ok: false, error: 'Choose another department.' }];
      const { data: src } = await admin.from('departments').select('id, sidebar').eq('id', sourceId).maybeSingle();
      if (!src) return [404, { ok: false, error: 'That department was not found.' }];
      const { row } = await readRow(admin, sourceId);
      const { config } = publishedOf(row, sourceId, src.sidebar);
      const visibleToAll = workspaceForViewer(config, { canCustomize: false, isMember: false, isLeader: false, isHead: false });
      return [200, { ok: true, config: withFreshIds(templateFrom(visibleToAll)) }];
    }

    if (action === 'workspace_banner_upload') {
      const r = await uploadDepartmentImage(admin, id, body.dataUrl, 'banner');
      if ('error' in r) return r.status === 503 && r.setup ? setup : [r.status, { ok: false, error: r.error }];
      await audit(admin, id, me, 'workspace.banner_uploaded', {});
      return [200, { ok: true, path: r.path }];
    }
  } catch (e) {
    if (missing(e)) return setup;
    throw e;
  }
  return null;
}

/**
 * A department picture (banner or Discovery photo), re-encoded as WebP by the server — strips
 * metadata and anything that is not a picture — and stored in the department's own folder.
 */
export async function uploadDepartmentImage(admin: any, departmentId: string, dataUrl: unknown, kind: 'banner' | 'photo'): Promise<{ path: string } | { status: number; error: string; setup?: boolean }> {
  const m = typeof dataUrl === 'string' ? dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!m) return { status: 400, error: 'Choose a PNG, JPG or WebP picture.' };
  const input = Buffer.from(m[2], 'base64');
  if (input.length > 4 * 1024 * 1024) return { status: 400, error: 'That picture is too large (4 MB max).' };
  let webp: Buffer;
  try {
    const sharp = (await import('sharp')).default;
    const img = sharp(input, { limitInputPixels: 40_000_000 }).rotate();
    webp = await (kind === 'banner'
      ? img.resize(1800, 600, { fit: 'cover', position: 'attention' })
      : img.resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    ).webp({ quality: 74 }).toBuffer();
  } catch {
    return { status: 400, error: 'That file is not a picture we can use.' };
  }
  const path = `${departmentId}/${randomUUID()}.webp`;
  const { error } = await admin.storage.from(BANNER_BUCKET).upload(path, webp, { contentType: 'image/webp', upsert: false, cacheControl: '31536000' });
  if (error) {
    console.error('[departments] image upload failed:', error.message);
    return /not found|bucket/i.test(error.message)
      ? { status: 503, error: WORKSPACE_SETUP_MSG, setup: true }
      : { status: 503, error: 'The picture could not be uploaded right now. Please try again.' };
  }
  return { path };
}
