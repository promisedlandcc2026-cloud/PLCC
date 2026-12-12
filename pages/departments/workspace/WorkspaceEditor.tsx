/**
 * Customize Workspace (Dec 12 2026). The page itself becomes the canvas: cards can be dragged,
 * resized, duplicated, hidden and removed, and the right-hand panel (a drawer on phones) has
 * Widgets, Layout, Design and Access, plus Templates and History. Changes stay in this editor until
 * "Save draft" (only customizers see drafts) or "Publish" (everyone sees it). Undo/redo, phone and
 * tablet previews, and a warning before leaving with unsaved changes. Every move also has a button,
 * so nothing needs drag-and-drop.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  History,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  Lock,
  Maximize2,
  Monitor,
  Palette,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { departmentsApi, DEPT_ROLE_LABELS, type DepartmentDetail, type DeptRole } from '../../../lib/departments';
import {
  ACCENTS,
  ACTION_INFO,
  BANNER_INFO,
  BANNER_PRESETS,
  CARD_STYLES,
  CONTENT_WIDGETS,
  EDIT_AUDIENCES,
  EDIT_LABELS,
  ICONS,
  METRIC_LABELS,
  QUICK_ACTIONS,
  SINGLE_WIDGETS,
  SIZE_LABELS,
  STAT_METRICS,
  TABS_ALWAYS_SHOWN,
  TAB_DEFAULT_LABELS,
  VIEW_AUDIENCES,
  VIEW_LABELS,
  WIDGET_GROUPS,
  WIDGET_INFO,
  WIDGET_SIZES,
  WIDGET_TYPES,
  accentColor,
  addSection,
  addWidget,
  bannerImage,
  canAddType,
  duplicateWidget,
  embedSrc,
  locate,
  moveSection,
  moveWidget,
  newId,
  nudgeWidget,
  removeSection,
  removeWidget,
  updateSection,
  updateWidget,
  widgetCount,
  widgetName,
  type LinkItem,
  type WidgetType,
  type WorkspaceConfig,
  type WorkspaceTabKey,
  type WorkspaceTheme,
  type WorkspaceWidget,
} from '../../../lib/workspace';
import { WorkspaceGrid, WorkspaceHero, WorkspaceTabs, orderTabs, pageBackground } from './WorkspaceView';
import type { SaveFn, WidgetEnv } from './Widgets';

type Panel = 'widgets' | 'layout' | 'design' | 'access' | 'templates' | 'history' | 'card';
type Device = 'desktop' | 'tablet' | 'mobile';
const DEVICE_WIDTH: Record<Device, number | null> = { desktop: null, tablet: 820, mobile: 390 };
const VIOLET = '#6d4fe0';

type Props = {
  data: DepartmentDetail;
  /** Tabs this person can open (key → icon), for the tab bar preview. */
  tabIcons: Map<WorkspaceTabKey, React.ReactNode>;
  env: Omit<WidgetEnv, 'accent' | 'editing'>;
  onSave: SaveFn;
  /** Leave the builder; reload = fetch the department again. */
  onExit: (reload: boolean, message?: string) => void;
  onReload: () => Promise<void>;
};

const post = (body: Record<string, unknown>) => departmentsApi.post(body) as Promise<any>;

export default function WorkspaceEditor({ data, tabIcons, env, onSave, onExit, onReload }: Props) {
  const ws = data.workspace!;
  const d = data.department;
  const start = ws.draft?.config || ws.config;
  const [config, setConfig] = useState<WorkspaceConfig>(start);
  const [past, setPast] = useState<WorkspaceConfig[]>([]);
  const [future, setFuture] = useState<WorkspaceConfig[]>([]);
  const [saved, setSaved] = useState(() => JSON.stringify(start));
  const [hasDraft, setHasDraft] = useState(Boolean(ws.draft));
  const [base, setBase] = useState({ version: ws.version, draftVersion: ws.draftVersion || 0 });
  const [panel, setPanel] = useState<Panel>('widgets');
  const [selected, setSelected] = useState('');
  const [device, setDevice] = useState<Device>('desktop');
  const [preview, setPreview] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState<'' | 'draft' | 'publish' | 'discard'>('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<null | { message: string; retry: 'draft' | 'publish' }>(null);
  const [notice, setNotice] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [note, setNote] = useState('');
  const dirty = JSON.stringify(config) !== saved;

  // ---- history
  const commit = useCallback((next: WorkspaceConfig | ((c: WorkspaceConfig) => WorkspaceConfig)) => {
    setConfig((cur) => {
      const value = typeof next === 'function' ? next(cur) : next;
      if (value === cur) return cur;
      setPast((p) => [...p.slice(-59), cur]);
      setFuture([]);
      return value;
    });
  }, []);
  const undo = useCallback(() => {
    setPast((p) => {
      if (!p.length) return p;
      const prev = p[p.length - 1];
      setConfig((cur) => { setFuture((f) => [cur, ...f].slice(0, 60)); return prev; });
      return p.slice(0, -1);
    });
  }, []);
  const redo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f;
      const next = f[0];
      setConfig((cur) => { setPast((p) => [...p, cur].slice(-60)); return next; });
      return f.slice(1);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  // ---- unsaved-changes warning
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const flash = (m: string) => { setNotice(m); window.setTimeout(() => setNotice(''), 2600); };
  const accent = accentColor(config.theme, d.color);
  const fullEnv: WidgetEnv = { ...env, accent, editing: true };

  // ---- save / publish
  const save = async (kind: 'draft' | 'publish', force = false) => {
    setBusy(kind);
    setError('');
    setConflict(null);
    try {
      if (kind === 'draft') {
        const r = await post({ action: 'workspace_save_draft', id: d.id, config, baseDraftVersion: base.draftVersion, force });
        setBase((b) => ({ ...b, draftVersion: r.draftVersion }));
        setSaved(JSON.stringify(config));
        setHasDraft(true);
        flash('Draft saved — only people who customize can see it');
      } else {
        await post({ action: 'workspace_publish', id: d.id, config, baseVersion: base.version, baseDraftVersion: base.draftVersion, note, force });
        setSaved(JSON.stringify(config));
        onExit(true, 'Workspace published');
      }
    } catch (e) {
      const err = e as Error;
      if (/while you were editing/.test(err.message)) setConflict({ message: err.message, retry: kind });
      else setError(err.message);
    } finally {
      setBusy('');
      setPublishing(false);
    }
  };

  const discardDraft = async () => {
    if (!window.confirm('Delete the saved draft? The published workspace stays as it is.')) return;
    setBusy('discard');
    try {
      const r = await post({ action: 'workspace_discard_draft', id: d.id, baseDraftVersion: base.draftVersion });
      setBase((b) => ({ ...b, draftVersion: r.draftVersion }));
      setHasDraft(false);
      setConfig(ws.config);
      setSaved(JSON.stringify(ws.config));
      setPast([]);
      setFuture([]);
      flash('Draft deleted');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const cancel = () => {
    if (dirty && !window.confirm('Leave without saving? Your unsaved changes will be lost.')) return;
    onExit(false);
  };

  const loadLatest = async () => {
    if (!window.confirm('Load the latest version? Changes you have not saved will be lost.')) return;
    setConflict(null);
    await onReload();
  };

  // ---- canvas editing
  const select = (id: string) => { setSelected(id); setPanel('card'); setDrawer(true); };
  const dragRef = useRef<{ kind: 'move'; id: string } | { kind: 'add'; type: WidgetType } | null>(null);
  const [dropAt, setDropAt] = useState<string>('');

  const dropInto = (sectionId: string, index: number) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDropAt('');
    if (!drag) return;
    if (drag.kind === 'add') {
      const r = addWidget(config, drag.type, sectionId, index);
      if (r) { commit(r.config); setSelected(r.id); }
      return;
    }
    const at = locate(config, drag.id);
    if (!at) return;
    const sameSection = config.sections[at.section].id === sectionId;
    commit(moveWidget(config, drag.id, sectionId, sameSection && at.index < index ? index - 1 : index));
  };

  const cycleSize = (w: WorkspaceWidget) => {
    const i = WIDGET_SIZES.indexOf(w.size);
    commit((c) => updateWidget(c, w.id, { size: WIDGET_SIZES[(i + 1) % WIDGET_SIZES.length] }));
  };

  const editChrome = {
    sectionHeader: (s: WorkspaceConfig['sections'][number], i: number) => (
      <div className="mb-3 flex items-center gap-2">
        <span className="text-[11px] font-black uppercase tracking-[0.16em] text-gray-500">{s.title || `Section ${i + 1}`}</span>
        {s.hidden ? <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold text-gray-600">Hidden</span> : null}
        <button type="button" onClick={() => { setPanel('layout'); setDrawer(true); }} className="ml-auto text-xs font-bold text-[#6d4fe0]">Edit sections</button>
      </div>
    ),
    sectionEnd: (s: WorkspaceConfig['sections'][number]) => (
      <div
        onDragOver={(e) => { if (dragRef.current) { e.preventDefault(); setDropAt(`end:${s.id}`); } }}
        onDragLeave={() => setDropAt('')}
        onDrop={(e) => { e.preventDefault(); dropInto(s.id, s.widgets.length); }}
        className={`flex min-h-[64px] items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-sm font-bold transition-colors ${dropAt === `end:${s.id}` ? 'border-[#6d4fe0] bg-[#6d4fe0]/10 text-[#6d4fe0]' : 'border-[#cbbdf5] bg-white/50 text-[#6d4fe0]'}`}
      >
        <button type="button" onClick={() => { setPanel('widgets'); setDrawer(true); }} className="inline-flex min-h-[44px] items-center gap-2 px-3">
          <Plus size={18} aria-hidden /> Drag & drop a widget here
        </button>
      </div>
    ),
    card: (w: WorkspaceWidget, s: WorkspaceConfig['sections'][number], index: number, children: React.ReactNode) => {
      const isSel = selected === w.id;
      const before = dropAt === `before:${w.id}`;
      return (
        <div
          className={`group relative h-full rounded-[24px] outline-offset-4 transition-shadow ${isSel ? 'outline outline-2' : 'outline-dashed outline-1'} ${before ? 'shadow-[-6px_0_0_0_#6d4fe0]' : ''}`}
          style={{ outlineColor: isSel ? VIOLET : '#cbbdf5' }}
          onDragOver={(e) => { if (dragRef.current) { e.preventDefault(); setDropAt(`before:${w.id}`); } }}
          onDrop={(e) => { e.preventDefault(); dropInto(s.id, index); }}
          onClick={(e) => { if ((e.target as HTMLElement).closest('button, a, input, textarea, select, label')) return; select(w.id); }}
        >
          {children}
          <button
            type="button"
            draggable
            onDragStart={(e) => { dragRef.current = { kind: 'move', id: w.id }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', w.id); }}
            onDragEnd={() => { dragRef.current = null; setDropAt(''); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); commit((c) => nudgeWidget(c, w.id, -1)); }
              if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); commit((c) => nudgeWidget(c, w.id, 1)); }
            }}
            aria-label={`Move ${widgetName(w)} (drag, or use the arrow keys)`}
            title="Drag to move · arrow keys also move"
            className="absolute -left-2.5 -top-2.5 z-10 flex h-8 w-8 cursor-grab items-center justify-center rounded-lg text-white shadow-md active:cursor-grabbing"
            style={{ background: VIOLET }}
          >
            <GripVertical size={16} aria-hidden />
          </button>
          <div className="absolute -top-3.5 right-3 z-10 flex items-center gap-0.5 rounded-xl border border-gray-200 bg-white p-0.5 shadow-md">
            <Tool label={`Edit ${widgetName(w)}`} onClick={() => select(w.id)}><Pencil size={15} /></Tool>
            <Tool label={`Size: ${SIZE_LABELS[w.size]} — change`} onClick={() => cycleSize(w)}><Maximize2 size={15} /></Tool>
            {SINGLE_WIDGETS.includes(w.type) ? null : (
              <Tool label={`Duplicate ${widgetName(w)}`} onClick={() => { const r = duplicateWidget(config, w.id); if (r) commit(r.config); }}><Copy size={15} /></Tool>
            )}
            <Tool label={w.hidden ? `Show ${widgetName(w)}` : `Hide ${widgetName(w)}`} onClick={() => commit((c) => updateWidget(c, w.id, { hidden: !w.hidden }))}>{w.hidden ? <EyeOff size={15} /> : <Eye size={15} />}</Tool>
            <Tool label={`Remove ${widgetName(w)}`} danger onClick={() => { commit((c) => removeWidget(c, w.id)); if (selected === w.id) setSelected(''); }}><Trash2 size={15} /></Tool>
          </div>
          {w.hidden || w.view !== 'everyone' ? (
            <span className="pointer-events-none absolute -bottom-2.5 left-4 z-10 inline-flex items-center gap-1 rounded-full bg-[#f1ecfe] px-2 py-0.5 text-[10px] font-bold text-[#5536c8]">
              <Lock size={10} aria-hidden /> {w.hidden ? 'Hidden' : VIEW_LABELS[w.view]}
            </span>
          ) : null}
        </div>
      );
    },
  };

  const tabs = orderTabs(config, tabIcons, true);
  const deviceWidth = DEVICE_WIDTH[device];

  const panelBody = (
    <EditorPanel
      panel={panel}
      setPanel={setPanel}
      config={config}
      commit={commit}
      selected={selected}
      setSelected={setSelected}
      data={data}
      onSave={onSave}
      dragRef={dragRef}
      device={device}
      setDevice={setDevice}
      hasDraft={hasDraft}
      onDiscardDraft={() => void discardDraft()}
      onClose={() => setDrawer(false)}
      onDone={flash}
    />
  );

  return (
    <div className="pb-28">
      {/* Toolbar */}
      <div className="sticky top-0 z-40 border-b border-[#e6dfcc] bg-[#fbf9f3]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-2 px-3 py-2.5 sm:px-4">
          <div className="mr-auto min-w-0">
            <p className="truncate text-sm font-black text-[#0d1a14]">Customize · {d.name}</p>
            <p className="truncate text-xs text-gray-500">
              {dirty ? 'Unsaved changes' : hasDraft ? `Draft saved${ws.draft?.updatedByName ? ` by ${ws.draft.updatedByName}` : ''} · not published yet` : ws.isDefault ? 'Default workspace · not customized yet' : `Published${ws.publishedByName ? ` by ${ws.publishedByName}` : ''}`}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <IconBtn label="Undo" disabled={!past.length} onClick={undo}><Undo2 size={17} /></IconBtn>
            <IconBtn label="Redo" disabled={!future.length} onClick={redo}><Redo2 size={17} /></IconBtn>
          </div>
          <div className="hidden items-center rounded-xl border border-gray-200 bg-white p-0.5 md:flex" role="group" aria-label="Preview size">
            {([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]] as const).map(([k, I]) => (
              <button key={k} type="button" onClick={() => setDevice(k)} aria-pressed={device === k} aria-label={`${k} preview`} className={`flex h-9 w-10 items-center justify-center rounded-lg ${device === k ? 'bg-[#0f3d2c] text-white' : 'text-gray-500 hover:bg-gray-100'}`}><I size={16} aria-hidden /></button>
            ))}
          </div>
          <button type="button" onClick={() => setPreview((p) => !p)} aria-pressed={preview} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-sm font-bold ${preview ? 'border-[#0f3d2c] bg-[#0f3d2c] text-white' : 'border-gray-200 bg-white text-[#0d1a14]'}`}>
            <Eye size={15} aria-hidden /> <span className="hidden sm:inline">{preview ? 'Back to editing' : 'Preview'}</span>
          </button>
          <button type="button" onClick={cancel} className="min-h-[40px] rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-gray-700">Cancel</button>
          <button type="button" disabled={Boolean(busy) || !dirty} onClick={() => void save('draft')} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0f3d2c] bg-white px-3 text-sm font-bold text-[#0f3d2c] disabled:opacity-40">
            {busy === 'draft' ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Save size={15} aria-hidden />} <span className="hidden sm:inline">Save draft</span>
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={() => setPublishing(true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0f3d2c] px-4 text-sm font-bold text-white shadow-sm disabled:opacity-50">
            <Check size={16} aria-hidden /> Publish
          </button>
        </div>
        {conflict ? (
          <div role="alert" className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3">
              <AlertTriangle size={17} className="shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">{conflict.message}</span>
              <button type="button" onClick={() => void loadLatest()} className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 font-bold">Load latest</button>
              <button type="button" onClick={() => { if (window.confirm('Replace their changes with yours?')) void save(conflict.retry, true); }} className="min-h-[36px] rounded-lg bg-amber-800 px-3 font-bold text-white">Overwrite with mine</button>
            </div>
          </div>
        ) : null}
        {error ? <p role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-center text-sm font-semibold text-red-800">{error}</p> : null}
        {!ws.ready ? <p className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">Saving needs a one-time database update (20261212090000_department_workspaces.sql). You can try things out here meanwhile.</p> : null}
      </div>

      <div className={`mx-auto max-w-[1500px] px-3 pt-5 sm:px-4 ${preview ? '' : 'lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6'}`}>
        {/* Canvas */}
        <div className="min-w-0">
          <div className="mx-auto transition-[max-width] duration-300" style={{ maxWidth: deviceWidth ?? undefined }}>
            <div className={`rounded-[30px] ${deviceWidth ? 'border-[10px] border-[#1d2a23] shadow-2xl' : ''} overflow-hidden`} style={{ background: pageBackground(config.theme, accent) }}>
              <div className={deviceWidth ? 'max-h-[78vh] overflow-y-auto p-3' : 'p-1 sm:p-2'}>
                <WorkspaceHero data={data} theme={config.theme} accent={accent} compact={Boolean(deviceWidth)} />
                <div className="mt-4"><WorkspaceTabs tabs={tabs} active="overview" onSelect={() => undefined} disabled /></div>
                <div className={preview ? 'mt-5' : 'mt-7'}>
                  <WorkspaceGrid config={preview ? { ...config, sections: config.sections.filter((s) => !s.hidden).map((s) => ({ ...s, widgets: s.widgets.filter((w) => !w.hidden) })) } : config} env={{ ...fullEnv, editing: !preview }} edit={preview ? undefined : editChrome} />
                </div>
                {!preview ? (
                  <button type="button" onClick={() => commit((c) => addSection(c))} className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-bold text-[#0d1a14]">
                    <Plus size={16} aria-hidden /> Add section
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Panel: right column on wide screens; drawer on phones and tablets. */}
        {!preview ? (
          <aside className="hidden lg:block" aria-label="Customize workspace">
            <div className="sticky top-[84px] max-h-[calc(100vh-100px)] overflow-y-auto rounded-[24px] border border-[#e6dfcc] bg-white shadow-[0_12px_40px_-20px_rgba(13,26,20,0.35)]">{panelBody}</div>
          </aside>
        ) : null}
      </div>

      {!preview ? (
        <>
          <button type="button" onClick={() => setDrawer(true)} className="fixed bottom-5 right-5 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0f3d2c] px-5 text-sm font-bold text-white shadow-xl lg:hidden">
            <Palette size={17} aria-hidden /> Customize panel
          </button>
          {drawer ? (
            <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Customize workspace">
              <button type="button" aria-label="Close panel" className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
              <div className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[26px] bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:inset-x-auto sm:right-0 sm:top-0 sm:h-full sm:max-h-none sm:w-[420px] sm:rounded-none">
                {panelBody}
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {publishing ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Publish workspace">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-black text-[#0d1a14]">Publish this workspace?</h2>
            <p className="mt-1 text-sm text-gray-600">Everyone in {d.name} (and anyone each card allows) will see it straight away. The current version is kept in History.</p>
            <label className="mt-4 block text-sm font-bold text-gray-700" htmlFor="ws-note">What changed? <span className="font-normal text-gray-400">(optional)</span></label>
            <input id="ws-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="e.g. Added the prayer watch rota" className="mt-1 min-h-[44px] w-full rounded-xl border border-gray-200 px-3 text-base" />
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setPublishing(false)} className="min-h-[44px] rounded-xl bg-gray-100 px-4 text-sm font-bold text-gray-700">Not yet</button>
              <button type="button" disabled={busy === 'publish'} onClick={() => void save('publish')} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0f3d2c] px-5 text-sm font-bold text-white disabled:opacity-50">
                {busy === 'publish' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />} Publish
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="fixed bottom-6 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0d1a14] px-5 py-3 text-sm font-bold text-white shadow-lg">
          <Check size={16} aria-hidden /> {notice}
        </div>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- bits */

function Tool({ label, onClick, children, danger }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={label} title={label} className={`flex h-8 w-8 items-center justify-center rounded-lg ${danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-600 hover:bg-gray-100'}`}>
      {children}
    </button>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 disabled:opacity-35">
      {children}
    </button>
  );
}

function Heading({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-2.5 mt-5 first:mt-0">
      <h3 className="text-sm font-black text-[#0d1a14]">{children}</h3>
      {sub ? <p className="text-xs text-gray-500">{sub}</p> : null}
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 4)}, minmax(0, 1fr))` }}>
      {options.map(([k, l]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={`min-h-[40px] rounded-xl border px-2 text-xs font-bold ${value === k ? 'border-[#0f3d2c] bg-[#0f3d2c] text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>{l}</button>
      ))}
    </div>
  );
}

function TextInput({ label, value, onChange, max, placeholder, multiline }: { label: string; value: string; onChange: (v: string) => void; max: number; placeholder?: string; multiline?: boolean }) {
  const cls = 'mt-1 w-full rounded-xl border border-gray-200 px-3 text-base text-[#0d1a14] focus:border-[#0f3d2c] focus:outline-none';
  return (
    <label className="block text-xs font-bold text-gray-600">
      {label}
      {multiline ? <textarea value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} placeholder={placeholder} rows={5} className={`${cls} py-2`} /> : <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} placeholder={placeholder} className={`${cls} min-h-[42px]`} />}
    </label>
  );
}

function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <label className="block text-xs font-bold text-gray-600">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="mt-1 min-h-[42px] w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-[#0d1a14]">
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </label>
  );
}

function MiniBtn({ label, onClick, disabled, children, danger }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-30 ${danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-600 hover:bg-gray-100'}`}>
      {children}
    </button>
  );
}

/* --------------------------------------------------------------- panel */

type PanelProps = {
  panel: Panel;
  setPanel: (p: Panel) => void;
  config: WorkspaceConfig;
  commit: (next: WorkspaceConfig | ((c: WorkspaceConfig) => WorkspaceConfig)) => void;
  selected: string;
  setSelected: (id: string) => void;
  data: DepartmentDetail;
  onSave: SaveFn;
  dragRef: React.MutableRefObject<{ kind: 'move'; id: string } | { kind: 'add'; type: WidgetType } | null>;
  device: Device;
  setDevice: (d: Device) => void;
  hasDraft: boolean;
  onDiscardDraft: () => void;
  onClose: () => void;
  onDone: (m: string) => void;
};

function EditorPanel(p: PanelProps) {
  const main: [Panel, string][] = [['widgets', 'Widgets'], ['layout', 'Layout'], ['design', 'Design'], ['access', 'Access']];
  const sel = p.selected ? p.config.sections.flatMap((s) => s.widgets).find((w) => w.id === p.selected) : null;
  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-black text-[#0d1a14]"><Palette size={20} className="text-[#b8862f]" aria-hidden /> Customize Workspace</h2>
          <p className="mt-1 text-xs text-gray-500">Add, remove, rearrange and configure cards to fit your team’s needs.</p>
        </div>
        <button type="button" onClick={p.onClose} aria-label="Close panel" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100 lg:hidden"><X size={18} aria-hidden /></button>
      </div>

      {p.panel === 'card' && sel ? (
        <CardPanel {...p} w={sel} />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-4 gap-1 rounded-2xl bg-[#f5f1e6] p-1" role="tablist" aria-label="Customize">
            {main.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={p.panel === k} onClick={() => p.setPanel(k)} className={`min-h-[40px] rounded-xl text-sm font-bold ${p.panel === k ? 'bg-[#0f3d2c] text-white shadow-sm' : 'text-gray-600'}`}>{l}</button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <button type="button" onClick={() => p.setPanel('templates')} className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${p.panel === 'templates' ? 'bg-[#f3eedf] text-[#5c4413]' : 'text-gray-600 hover:bg-gray-50'}`}><LayoutTemplate size={14} aria-hidden /> Templates</button>
            <button type="button" onClick={() => p.setPanel('history')} className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${p.panel === 'history' ? 'bg-[#f3eedf] text-[#5c4413]' : 'text-gray-600 hover:bg-gray-50'}`}><History size={14} aria-hidden /> History</button>
          </div>
          <div className="mt-4">
            {p.panel === 'widgets' || (p.panel === 'card' && !sel) ? <WidgetsPanel {...p} /> : null}
            {p.panel === 'layout' ? <LayoutPanel {...p} /> : null}
            {p.panel === 'design' ? <DesignPanel {...p} /> : null}
            {p.panel === 'access' ? <AccessPanel {...p} /> : null}
            {p.panel === 'templates' ? <TemplatesPanel {...p} /> : null}
            {p.panel === 'history' ? <HistoryPanel {...p} /> : null}
          </div>
        </>
      )}
    </div>
  );
}

/* ---- Widgets */

function WidgetsPanel({ config, commit, setSelected, setPanel, dragRef, onClose }: PanelProps) {
  const [target, setTarget] = useState(config.sections[0]?.id || '');
  const sectionId = config.sections.some((s) => s.id === target) ? target : config.sections[0]?.id;
  return (
    <div>
      <Heading sub="Drag a widget onto the page, or tap to add it">Add widgets</Heading>
      {config.sections.length > 1 ? (
        <div className="mb-3">
          <Select label="Tap adds to" value={sectionId || ''} options={config.sections.map((s, i) => [s.id, s.title || `Section ${i + 1}`] as const)} onChange={setTarget} />
        </div>
      ) : null}
      {WIDGET_GROUPS.map((g) => (
        <div key={g} className="mb-4">
          <p className="mb-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-gray-400">{g}</p>
          <div className="grid grid-cols-3 gap-2">
            {WIDGET_TYPES.filter((t) => WIDGET_INFO[t].group === g).map((t) => {
              const info = WIDGET_INFO[t];
              const Icon = info.icon;
              const ok = canAddType(config, t);
              return (
                <button
                  key={t}
                  type="button"
                  draggable={ok}
                  disabled={!ok}
                  onDragStart={(e) => { dragRef.current = { kind: 'add', type: t }; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', t); }}
                  onDragEnd={() => { dragRef.current = null; }}
                  onClick={() => {
                    const r = addWidget(config, t, sectionId);
                    if (!r) return;
                    commit(r.config);
                    setSelected(r.id);
                    setPanel('card');
                    onClose();
                    window.setTimeout(() => document.querySelector(`[aria-label="${CSS.escape(info.name)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
                  }}
                  title={ok ? info.blurb : 'Already on the page (one per workspace)'}
                  className="flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#ebe6d8] bg-white px-1.5 py-2 text-center text-[11px] font-bold leading-tight text-[#0d1a14] hover:border-[#0f3d2c] hover:bg-[#faf8f2] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Icon size={20} className="text-[#b8862f]" aria-hidden />
                  {info.name}
                  {!ok ? <span className="text-[9px] font-semibold text-gray-400">On the page</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="rounded-xl bg-[#f7f6f2] p-3 text-xs text-gray-500">Custom forms, photo galleries and department tools like equipment inventory and prayer assignments need their own records first — they’re planned as separate modules.</p>
    </div>
  );
}

/* ---- Card settings */

function CardPanel({ w, config, commit, setPanel, setSelected }: PanelProps & { w: WorkspaceWidget }) {
  const info = WIDGET_INFO[w.type];
  const set = (patch: Partial<WorkspaceWidget>) => commit((c) => updateWidget(c, w.id, patch));
  const setCfg = (patch: Partial<WorkspaceWidget['config']>) => commit((c) => updateWidget(c, w.id, { config: { ...w.config, ...patch } }));
  const at = locate(config, w.id);
  const single = SINGLE_WIDGETS.includes(w.type);
  const isContent = CONTENT_WIDGETS.includes(w.type);
  return (
    <div className="mt-4">
      <button type="button" onClick={() => { setSelected(''); setPanel('widgets'); }} className="mb-3 inline-flex min-h-[36px] items-center gap-1 text-sm font-bold text-[#0f3d2c]"><ChevronLeft size={16} aria-hidden /> All settings</button>
      <div className="flex items-center gap-3 rounded-2xl bg-[#f7f6f2] p-3">
        <info.icon size={22} className="shrink-0 text-[#b8862f]" aria-hidden />
        <div className="min-w-0">
          <p className="truncate font-black text-[#0d1a14]">{widgetName(w)}</p>
          <p className="text-xs text-gray-500">{info.blurb}</p>
        </div>
      </div>

      <Heading>Card</Heading>
      <div className="space-y-3">
        <TextInput label="Title" value={w.title || ''} onChange={(v) => set({ title: v || undefined })} max={60} placeholder={info.name} />
        <TextInput label="Description (optional)" value={w.description || ''} onChange={(v) => set({ description: v || undefined })} max={200} />
        <div>
          <p className="text-xs font-bold text-gray-600">Icon</p>
          <IconPicker value={w.icon || ''} onChange={(v) => set({ icon: v || undefined })} defaultLabel="Usual" />
        </div>
      </div>

      <Heading>Content</Heading>
      <ContentEditor w={w} setCfg={setCfg} />

      <Heading>Size & style</Heading>
      <Seg label="Size" value={w.size} options={WIDGET_SIZES.map((s) => [s, SIZE_LABELS[s]] as const)} onChange={(v) => set({ size: v })} />
      <div className="mt-2">
        <Select label="Card style" value={(w.style || '') as any} options={[['', 'Workspace default'], ...CARD_STYLES.map((s) => [s, s[0].toUpperCase() + s.slice(1)] as const), ['accent', 'Accent (deep green)']] as any} onChange={(v: string) => set({ style: (v || undefined) as WorkspaceWidget['style'] })} />
      </div>

      <Heading sub="The server leaves restricted cards out for everyone else">Who can see & edit</Heading>
      <div className="space-y-2">
        <Select label="Who can see this card" value={w.view} options={VIEW_AUDIENCES.map((v) => [v, VIEW_LABELS[v]] as const)} onChange={(v) => set({ view: v })} />
        {isContent ? <Select label="Who can change its content" value={w.edit} options={EDIT_AUDIENCES.map((v) => [v, EDIT_LABELS[v]] as const)} onChange={(v) => set({ edit: v })} /> : null}
        <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 text-sm font-bold text-gray-700">
          Hide this card
          <input type="checkbox" checked={Boolean(w.hidden)} onChange={() => set({ hidden: !w.hidden })} className="h-5 w-5 accent-[#0f3d2c]" />
        </label>
      </div>

      <Heading>Move</Heading>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => commit((c) => nudgeWidget(c, w.id, -1))} className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-gray-200 px-3 text-sm font-bold"><ArrowUp size={15} aria-hidden /> Earlier</button>
        <button type="button" onClick={() => commit((c) => nudgeWidget(c, w.id, 1))} className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-gray-200 px-3 text-sm font-bold"><ArrowDown size={15} aria-hidden /> Later</button>
        {config.sections.length > 1 && at ? (
          <div className="min-w-[150px] flex-1">
            <Select label="Section" value={config.sections[at.section].id} options={config.sections.map((s, i) => [s.id, s.title || `Section ${i + 1}`] as const)} onChange={(sid) => commit((c) => moveWidget(c, w.id, sid, 999))} />
          </div>
        ) : null}
      </div>

      <div className="mt-6 flex gap-2 border-t border-gray-100 pt-4">
        {!single ? <button type="button" onClick={() => { const r = duplicateWidget(config, w.id); if (r) { commit(r.config); setSelected(r.id); } }} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-gray-200 text-sm font-bold"><Copy size={15} aria-hidden /> Duplicate</button> : null}
        <button type="button" onClick={() => { commit((c) => removeWidget(c, w.id)); setSelected(''); setPanel('widgets'); }} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 text-sm font-bold text-red-700"><Trash2 size={15} aria-hidden /> Remove</button>
      </div>
      <p className="mt-2 text-xs text-gray-400">Removing a card never deletes the department’s records — only the card.</p>
    </div>
  );
}

function IconPicker({ value, onChange, defaultLabel }: { value: string; onChange: (v: string) => void; defaultLabel: string }) {
  return (
    <div className="mt-1 grid grid-cols-8 gap-1">
      <button type="button" onClick={() => onChange('')} aria-pressed={!value} className={`col-span-2 min-h-[36px] rounded-lg border text-[11px] font-bold ${!value ? 'border-[#0f3d2c] bg-[#0f3d2c] text-white' : 'border-gray-200 text-gray-600'}`}>{defaultLabel}</button>
      {Object.entries(ICONS).map(([k, I]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-label={k} aria-pressed={value === k} className={`flex h-9 items-center justify-center rounded-lg border ${value === k ? 'border-[#0f3d2c] bg-[#0f3d2c] text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}><I size={16} aria-hidden /></button>
      ))}
    </div>
  );
}

function LinksEditor({ links, onChange, max }: { links: LinkItem[]; onChange: (l: LinkItem[]) => void; max: number }) {
  return (
    <div className="space-y-2">
      {links.map((l, i) => (
        <div key={i} className="rounded-xl border border-gray-200 p-2">
          <div className="flex gap-1.5">
            <input value={l.label} onChange={(e) => onChange(links.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} maxLength={60} placeholder="Name" aria-label="Link name" className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-base" />
            <MiniBtn label="Remove link" danger onClick={() => onChange(links.filter((_, k) => k !== i))}><Trash2 size={14} aria-hidden /></MiniBtn>
          </div>
          <input value={l.url} onChange={(e) => onChange(links.map((x, k) => (k === i ? { ...x, url: e.target.value } : x)))} maxLength={500} inputMode="url" placeholder="https://" aria-label="Link address" className={`mt-1.5 min-h-[40px] w-full rounded-lg border px-2 text-base ${l.url && !/^https:\/\//i.test(l.url) ? 'border-red-300' : 'border-gray-200'}`} />
          {l.url && !/^https:\/\//i.test(l.url) ? <p className="mt-1 text-xs text-red-700">Links must start with https://</p> : null}
        </div>
      ))}
      {links.length < max ? <button type="button" onClick={() => onChange([...links, { label: '', url: 'https://' }])} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-gray-300 px-3 text-sm font-bold text-gray-600"><Plus size={15} aria-hidden /> Add link</button> : null}
    </div>
  );
}

function ContentEditor({ w, setCfg }: { w: WorkspaceWidget; setCfg: (p: Partial<WorkspaceWidget['config']>) => void }) {
  const c = w.config;
  switch (w.type) {
    case 'text': return <TextInput label="Text (links become tappable)" value={c.body || ''} onChange={(v) => setCfg({ body: v })} max={4000} multiline />;
    case 'scripture': return (
      <div className="space-y-2">
        <TextInput label="Verse" value={c.text || ''} onChange={(v) => setCfg({ text: v })} max={1000} multiline />
        <TextInput label="Reference" value={c.reference || ''} onChange={(v) => setCfg({ reference: v })} max={80} placeholder="e.g. Psalm 100:2 (KJV)" />
      </div>
    );
    case 'resources': return <LinksEditor links={c.links || []} onChange={(l) => setCfg({ links: l })} max={12} />;
    case 'checklist': {
      const items = c.items || [];
      return (
        <div className="space-y-1.5">
          {items.map((it, i) => (
            <div key={it.id} className="flex items-center gap-1.5">
              <input type="checkbox" checked={it.done} onChange={() => setCfg({ items: items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)) })} aria-label="Done" className="h-5 w-5 accent-[#0f3d2c]" />
              <input value={it.text} onChange={(e) => setCfg({ items: items.map((x) => (x.id === it.id ? { ...x, text: e.target.value } : x)) })} maxLength={200} aria-label={`Item ${i + 1}`} className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-base" />
              <MiniBtn label="Move up" disabled={i === 0} onClick={() => { const n = [...items]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setCfg({ items: n }); }}><ArrowUp size={14} aria-hidden /></MiniBtn>
              <MiniBtn label="Remove item" danger onClick={() => setCfg({ items: items.filter((x) => x.id !== it.id) })}><Trash2 size={14} aria-hidden /></MiniBtn>
            </div>
          ))}
          {items.length < 40 ? <button type="button" onClick={() => setCfg({ items: [...items, { id: newId('item'), text: '', done: false }] })} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-gray-300 px-3 text-sm font-bold text-gray-600"><Plus size={15} aria-hidden /> Add item</button> : null}
          <p className="text-xs text-gray-400">Empty items are left out when saving.</p>
        </div>
      );
    }
    case 'quick_actions': {
      const acts = c.actions || [];
      return (
        <div>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_ACTIONS.map((a) => (
              <label key={a} className="flex min-h-[40px] items-center gap-2 rounded-xl border border-gray-200 px-2.5 text-xs font-bold text-gray-700">
                <input type="checkbox" checked={acts.includes(a)} disabled={!acts.includes(a) && acts.length + (c.links?.length || 0) >= 8} onChange={() => setCfg({ actions: acts.includes(a) ? acts.filter((x) => x !== a) : [...acts, a] })} className="h-4 w-4 accent-[#0f3d2c]" />
                {ACTION_INFO[a].label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-500">Each person only sees the actions they’re allowed to use. Up to 8 buttons.</p>
          <p className="mb-1.5 mt-3 text-xs font-bold text-gray-600">Extra link buttons</p>
          <LinksEditor links={c.links || []} onChange={(l) => setCfg({ links: l })} max={Math.max(0, 8 - acts.length)} />
        </div>
      );
    }
    case 'stats': {
      const m = c.metrics || [];
      return (
        <div>
          <div className="grid grid-cols-2 gap-1.5">
            {STAT_METRICS.map((k) => (
              <label key={k} className="flex min-h-[40px] items-center gap-2 rounded-xl border border-gray-200 px-2.5 text-xs font-bold text-gray-700">
                <input type="checkbox" checked={m.includes(k)} disabled={!m.includes(k) && m.length >= 6} onChange={() => setCfg({ metrics: m.includes(k) ? m.filter((x) => x !== k) : [...m, k] })} className="h-4 w-4 accent-[#0f3d2c]" />
                {METRIC_LABELS[k]}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-500">Live counts from the department. A count someone isn’t allowed to see is left out for them.</p>
        </div>
      );
    }
    case 'members':
    case 'announcements':
    case 'upcoming':
    case 'schedule':
    case 'reports':
      return <Select label="How many to show" value={String(c.limit || (w.type === 'members' ? 8 : 3))} options={['3', '5', '8', '12', '20'].map((n) => [n, n] as const)} onChange={(v) => setCfg({ limit: Number(v) })} />;
    case 'embed': {
      const ok = embedSrc(c.url);
      return (
        <div className="space-y-2">
          <TextInput label="Link" value={c.url || ''} onChange={(v) => setCfg({ url: v })} max={500} placeholder="https://www.youtube.com/watch?v=…" />
          {c.url && !ok ? <p className="text-xs text-red-700">Only YouTube, Vimeo, Spotify, Google Calendar, Google Maps (embed link) and Google Drive/Docs/Forms links can be shown.</p> : null}
          {ok ? <p className="text-xs text-emerald-700">Shows as {ok.provider.replace('_', ' ')} in a safe frame.</p> : null}
          <Select label="Height" value={String(c.height || 360)} options={[['240', 'Short'], ['360', 'Medium'], ['520', 'Tall'], ['720', 'Very tall']] as const} onChange={(v) => setCfg({ height: Number(v) })} />
        </div>
      );
    }
    case 'mission':
    case 'responsibilities':
    case 'accountability':
    case 'core_values':
      return <p className="rounded-xl bg-[#f7f6f2] p-3 text-xs text-gray-600">This card shows the department’s own {w.type.replace('_', ' ')}. Edit the words with the pencil on the card once you leave Customize (Heads and anyone with “Edit values & responsibilities”).</p>;
    case 'leadership':
    case 'ka_link':
    case 'approvals':
      return <p className="rounded-xl bg-[#f7f6f2] p-3 text-xs text-gray-600">This card shows live information from the department — nothing to type here.</p>;
    default:
      return null;
  }
}

/* ---- Layout */

function LayoutPanel({ config, commit, setSelected, setPanel, device, setDevice }: PanelProps) {
  const tabs = config.tabs;
  const moveTab = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= tabs.length) return;
    const next = [...tabs];
    [next[i], next[j]] = [next[j], next[i]];
    commit((c) => ({ ...c, tabs: next }));
  };
  return (
    <div>
      <Heading sub="See how the page looks on each screen">Preview</Heading>
      <Seg label="Preview size" value={device} options={[['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Phone']] as const} onChange={setDevice} />

      <Heading sub="Rename, reorder and hide. Each card also has its own buttons.">Sections & cards</Heading>
      <div className="space-y-3">
        {config.sections.map((s, si) => (
          <div key={s.id} className="rounded-2xl border border-gray-200 p-3">
            <div className="flex items-center gap-1">
              <input value={s.title || ''} onChange={(e) => commit((c) => updateSection(c, s.id, { title: e.target.value || undefined }))} maxLength={60} placeholder={`Section ${si + 1} (no heading)`} aria-label={`Section ${si + 1} heading`} className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-sm font-bold" />
              <MiniBtn label="Move section up" disabled={si === 0} onClick={() => commit((c) => moveSection(c, s.id, -1))}><ArrowUp size={15} aria-hidden /></MiniBtn>
              <MiniBtn label="Move section down" disabled={si === config.sections.length - 1} onClick={() => commit((c) => moveSection(c, s.id, 1))}><ArrowDown size={15} aria-hidden /></MiniBtn>
              <MiniBtn label={s.hidden ? 'Show section' : 'Hide section'} onClick={() => commit((c) => updateSection(c, s.id, { hidden: !s.hidden }))}>{s.hidden ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}</MiniBtn>
              <MiniBtn label="Remove section (its cards move up)" danger disabled={config.sections.length < 2} onClick={() => commit((c) => removeSection(c, s.id))}><Trash2 size={15} aria-hidden /></MiniBtn>
            </div>
            <ul className="mt-2 space-y-1">
              {s.widgets.map((w, wi) => (
                <li key={w.id} className="flex items-center gap-1 rounded-xl bg-[#faf8f2] pl-2">
                  <button type="button" onClick={() => { setSelected(w.id); setPanel('card'); }} className={`min-h-[40px] min-w-0 flex-1 truncate text-left text-sm font-semibold ${w.hidden ? 'text-gray-400 line-through' : 'text-[#0d1a14]'}`}>{widgetName(w)}</button>
                  <select value={w.size} onChange={(e) => commit((c) => updateWidget(c, w.id, { size: e.target.value as WorkspaceWidget['size'] }))} aria-label={`${widgetName(w)} size`} className="h-9 rounded-lg border border-gray-200 bg-white px-1 text-xs">
                    {WIDGET_SIZES.map((z) => <option key={z} value={z}>{SIZE_LABELS[z]}</option>)}
                  </select>
                  <MiniBtn label={`Move ${widgetName(w)} earlier`} disabled={si === 0 && wi === 0} onClick={() => commit((c) => nudgeWidget(c, w.id, -1))}><ArrowUp size={14} aria-hidden /></MiniBtn>
                  <MiniBtn label={`Move ${widgetName(w)} later`} disabled={si === config.sections.length - 1 && wi === s.widgets.length - 1} onClick={() => commit((c) => nudgeWidget(c, w.id, 1))}><ArrowDown size={14} aria-hidden /></MiniBtn>
                </li>
              ))}
              {!s.widgets.length ? <li className="px-2 py-2 text-xs text-gray-400">No cards yet.</li> : null}
            </ul>
          </div>
        ))}
        <button type="button" onClick={() => commit((c) => addSection(c, 'New section'))} disabled={config.sections.length >= 12} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-gray-300 text-sm font-bold text-gray-700 disabled:opacity-40"><Plus size={15} aria-hidden /> Add section</button>
      </div>

      <Heading sub="People never see tabs they aren’t allowed to open">Department tabs</Heading>
      <ul className="space-y-1.5">
        {tabs.map((t, i) => (
          <li key={t.key} className="flex items-center gap-1">
            <input value={t.label || ''} onChange={(e) => commit((c) => ({ ...c, tabs: c.tabs.map((x) => (x.key === t.key ? { ...x, label: e.target.value || undefined } : x)) }))} maxLength={24} placeholder={TAB_DEFAULT_LABELS[t.key]} aria-label={`${TAB_DEFAULT_LABELS[t.key]} tab name`} className={`min-h-[40px] min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-sm ${t.hidden ? 'text-gray-400 line-through' : ''}`} />
            <MiniBtn label="Move tab left" disabled={i === 0} onClick={() => moveTab(i, -1)}><ArrowUp size={14} aria-hidden /></MiniBtn>
            <MiniBtn label="Move tab right" disabled={i === tabs.length - 1} onClick={() => moveTab(i, 1)}><ArrowDown size={14} aria-hidden /></MiniBtn>
            <MiniBtn label={TABS_ALWAYS_SHOWN.includes(t.key) ? 'Always shown' : t.hidden ? 'Show tab' : 'Hide tab'} disabled={TABS_ALWAYS_SHOWN.includes(t.key)} onClick={() => commit((c) => ({ ...c, tabs: c.tabs.map((x) => (x.key === t.key ? { ...x, hidden: !x.hidden } : x)) }))}>{t.hidden ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}</MiniBtn>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---- Design */

function DesignPanel({ config, commit, data }: PanelProps) {
  const t = config.theme;
  const set = (patch: Partial<WorkspaceTheme>) => commit((c) => ({ ...c, theme: { ...c.theme, ...patch } }));
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = async (file: File) => {
    setErr('');
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { setErr('Choose a PNG, JPG or WebP picture.'); return; }
    setUploading(true);
    try {
      const dataUrl = await shrink(file);
      const r = await post({ action: 'workspace_banner_upload', id: data.department.id, dataUrl });
      set({ banner: { kind: 'upload', path: r.path } });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setUploading(false);
    }
  };
  const img = bannerImage(t);
  return (
    <div>
      <Heading>Title & icon</Heading>
      <div className="space-y-3">
        <TextInput label="Title" value={t.title || ''} onChange={(v) => set({ title: v || undefined })} max={60} placeholder={data.department.name} />
        <TextInput label="Subtitle" value={t.subtitle || ''} onChange={(v) => set({ subtitle: v || undefined })} max={120} placeholder="e.g. Prayer • Watch • Cover • Support" />
        <div>
          <p className="text-xs font-bold text-gray-600">Department icon</p>
          <IconPicker value={t.icon || ''} onChange={(v) => set({ icon: v || undefined })} defaultLabel="Current" />
        </div>
      </div>

      <Heading sub="Pictures are resized and saved as WebP">Banner</Heading>
      {img ? <img src={img} alt="" className="mb-2 h-20 w-full rounded-xl object-cover" style={{ objectPosition: t.bannerPosition === 'top' ? 'center 20%' : t.bannerPosition === 'bottom' ? 'center 85%' : 'center' }} /> : null}
      <div className="grid grid-cols-3 gap-1.5">
        {BANNER_PRESETS.map((b) => {
          const on = t.banner.kind === 'preset' && t.banner.preset === b;
          const info = BANNER_INFO[b];
          return (
            <button key={b} type="button" onClick={() => set({ banner: { kind: 'preset', preset: b } })} aria-pressed={on} className={`relative h-14 overflow-hidden rounded-xl border-2 text-[11px] font-bold text-white ${on ? 'border-[#0f3d2c]' : 'border-transparent'}`} style={{ background: b === 'gold' ? 'linear-gradient(135deg,#7a5c1e,#d8b35a)' : accentColor(t, data.department.color) }}>
              {info.image ? <img src={info.image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
              <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1 py-0.5">{info.label}</span>
            </button>
          );
        })}
        <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed text-[11px] font-bold ${t.banner.kind === 'upload' ? 'border-[#0f3d2c] text-[#0f3d2c]' : 'border-gray-300 text-gray-600'}`}>
          {uploading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Upload size={16} aria-hidden />} {t.banner.kind === 'upload' ? 'Your picture' : 'Upload'}
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
      </div>
      {err ? <p role="alert" className="mt-2 text-xs text-red-700">{err}</p> : null}
      <div className="mt-2"><Seg label="Banner position" value={t.bannerPosition} options={[['top', 'Top'], ['center', 'Centre'], ['bottom', 'Bottom']] as const} onChange={(v) => set({ bannerPosition: v })} /></div>

      <Heading sub="Every colour keeps white text readable">Theme colour</Heading>
      <div className="flex flex-wrap gap-2">
        {ACCENTS.map((a) => {
          const shown = a || accentColor({ ...t, accent: '' }, data.department.color);
          const on = t.accent === a;
          return (
            <button key={a || 'dept'} type="button" onClick={() => set({ accent: a })} aria-pressed={on} aria-label={a ? `Colour ${a}` : 'Department colour'} title={a ? a : 'Department colour'} className={`relative h-10 w-10 rounded-full ${on ? 'ring-2 ring-[#0f3d2c] ring-offset-2' : ''}`} style={{ background: shown }}>
              {!a ? <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-white">Dept</span> : null}
            </button>
          );
        })}
      </div>

      <Heading>Card style</Heading>
      <div className="grid grid-cols-4 gap-1.5">
        {CARD_STYLES.map((s) => (
          <button key={s} type="button" onClick={() => set({ cardStyle: s })} aria-pressed={t.cardStyle === s} className={`rounded-xl border-2 p-1.5 text-[11px] font-bold ${t.cardStyle === s ? 'border-[#0f3d2c] text-[#0f3d2c]' : 'border-transparent text-gray-600'}`}>
            <span className={`mb-1 block h-8 rounded-lg ${s === 'default' ? 'border border-gray-200 bg-white shadow-sm' : s === 'elevated' ? 'bg-white shadow-md' : s === 'outline' ? 'border-2 border-gray-300 bg-white' : 'bg-gray-100'}`} />
            {s[0].toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      <Heading>Page</Heading>
      <div className="space-y-2">
        <Seg label="Background" value={t.background} options={[['warm', 'Warm'], ['white', 'White'], ['tint', 'Tinted']] as const} onChange={(v) => set({ background: v })} />
        <Seg label="Spacing" value={t.spacing} options={[['compact', 'Compact'], ['comfortable', 'Comfortable'], ['spacious', 'Spacious']] as const} onChange={(v) => set({ spacing: v })} />
        <Seg label="Section headings" value={t.sectionStyle} options={[['plain', 'Small'], ['titled', 'Bold'], ['divided', 'With lines']] as const} onChange={(v) => set({ sectionStyle: v })} />
      </div>
    </div>
  );
}

/** Shrink a picture in the browser before upload (keeps the request small on phones). */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 2000 / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture could not be opened.')); };
    img.src = url;
  });
}

/* ---- Access */

const DELEGABLE: DeptRole[] = ['ASSISTANT_HEAD', 'SECRETARY', 'TREASURER', 'MEMBER'];

function AccessPanel({ config, commit, data, onSave, setSelected, setPanel }: PanelProps) {
  const setup = data.rolesSetup;
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const has = (r: DeptRole, perm: string) => r === 'HEAD' || Boolean(setup?.matrix[r]?.includes(perm as any));
  const toggle = async (r: DeptRole) => {
    setBusy(r);
    setErr('');
    try { await onSave({ action: 'dept_permission_set', deptRole: r, permission: 'workspace.customize', allowed: !has(r, 'workspace.customize') }, 'Saved'); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  };
  const widgets = config.sections.flatMap((s) => s.widgets);
  return (
    <div>
      <Heading sub="Church admins and the Super Admin can always customize">Who can customize this workspace</Heading>
      {setup ? (
        <ul className="space-y-1.5">
          <li className="flex min-h-[44px] items-center justify-between rounded-xl bg-[#faf8f2] px-3 text-sm font-bold text-[#0d1a14]">Head <span className="text-xs text-gray-500">Always</span></li>
          {DELEGABLE.map((r) => (
            <li key={r}>
              <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 text-sm font-bold text-[#0d1a14]">
                {DEPT_ROLE_LABELS[r]}
                {busy === r ? <Loader2 size={16} className="animate-spin text-gray-400" aria-hidden /> : <input type="checkbox" checked={has(r, 'workspace.customize')} onChange={() => void toggle(r)} className="h-5 w-5 accent-[#0f3d2c]" />}
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-[#f7f6f2] p-3 text-xs text-gray-600">The Head or a church admin chooses who else can customize (Settings → Roles & rights).</p>
      )}
      {err ? <p role="alert" className="mt-2 text-xs text-red-700">{err}</p> : null}
      <p className="mt-2 text-xs text-gray-500">This saves straight away (it is not part of the draft). Custom roles are set in Settings → Roles & rights.</p>

      {setup ? (
        <>
          <Heading sub="Set in Settings → Roles & rights">Reports & money</Heading>
          <ul className="space-y-1 text-xs text-gray-600">
            <li><b className="text-[#0d1a14]">Submit reports:</b> {(['HEAD', ...DELEGABLE] as DeptRole[]).filter((r) => has(r, 'reports.submit')).map((r) => DEPT_ROLE_LABELS[r]).join(', ') || 'Head only'}</li>
            <li><b className="text-[#0d1a14]">See money:</b> {(['HEAD', ...DELEGABLE] as DeptRole[]).filter((r) => has(r, 'finance.view')).map((r) => DEPT_ROLE_LABELS[r]).join(', ')}, Finance and Pastors</li>
          </ul>
        </>
      ) : null}

      <Heading sub="Restricted cards never reach people who can’t see them">Who sees each card</Heading>
      <ul className="space-y-2">
        {widgets.map((w) => (
          <li key={w.id} className="rounded-xl border border-gray-200 p-2.5">
            <button type="button" onClick={() => { setSelected(w.id); setPanel('card'); }} className="mb-1.5 block w-full truncate text-left text-sm font-bold text-[#0d1a14]">{widgetName(w)}{w.hidden ? ' (hidden)' : ''}</button>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <Select label="Can see" value={w.view} options={VIEW_AUDIENCES.map((v) => [v, VIEW_LABELS[v]] as const)} onChange={(v) => commit((c) => updateWidget(c, w.id, { view: v }))} />
              {CONTENT_WIDGETS.includes(w.type) ? <Select label="Can edit content" value={w.edit} options={EDIT_AUDIENCES.map((v) => [v, EDIT_LABELS[v]] as const)} onChange={(v) => commit((c) => updateWidget(c, w.id, { edit: v }))} /> : <p className="self-end pb-2 text-[11px] text-gray-400">Live data — follows department rights</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---- Templates */

type TemplateList = { ready: boolean; builtIn: { key: string; name: string; description: string }[]; saved: { id: string; name: string; description: string; byName: string; mine: boolean }[]; departments: { id: string; name: string }[]; canApplyElsewhere: boolean };

function TemplatesPanel({ config, commit, data, onDone }: PanelProps) {
  const id = data.department.id;
  const [list, setList] = useState<TemplateList | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [targets, setTargets] = useState<string[]>([]);
  const load = useCallback(() => { post({ action: 'workspace_templates', id }).then(setList).catch((e) => setErr((e as Error).message)); }, [id]);
  useEffect(load, [load]);
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setErr('');
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  };
  const use = (key: string, label: string) => run(key, async () => {
    if (widgetCount(config) && !window.confirm(`Replace the current layout with “${label}”? You can undo this.`)) return;
    const r = await post({ action: 'workspace_template_get', id, key });
    commit(r.config);
    onDone(`${label} loaded — publish when ready`);
  });
  return (
    <div>
      <Heading sub="Loads into the editor; nothing changes until you publish">Start from</Heading>
      <div className="space-y-1.5">
        <button type="button" disabled={Boolean(busy)} onClick={() => void use('default', 'Department default')} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-gray-200 px-3 text-left hover:bg-[#faf8f2]">
          <RotateCcw size={17} className="shrink-0 text-[#b8862f]" aria-hidden />
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold">Reset to default</span><span className="block text-xs text-gray-500">This department’s starting layout</span></span>
        </button>
        {(list?.builtIn || []).map((t) => (
          <button key={t.key} type="button" disabled={Boolean(busy)} onClick={() => void use(t.key, t.name)} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-gray-200 px-3 text-left hover:bg-[#faf8f2]">
            {busy === t.key ? <Loader2 size={17} className="shrink-0 animate-spin" aria-hidden /> : <LayoutGrid size={17} className="shrink-0 text-[#b8862f]" aria-hidden />}
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{t.name}</span><span className="block text-xs text-gray-500">{t.description}</span></span>
          </button>
        ))}
      </div>
      {!list && !err ? <p className="mt-2 text-xs text-gray-400">Loading templates…</p> : null}

      {list?.saved.length ? (
        <>
          <Heading>Saved by your church</Heading>
          <ul className="space-y-1.5">
            {list.saved.map((t) => (
              <li key={t.id} className="flex items-center gap-1 rounded-xl border border-gray-200 pl-3">
                <button type="button" disabled={Boolean(busy)} onClick={() => void use(t.id, t.name)} className="min-h-[48px] min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-bold">{t.name}</span>
                  <span className="block truncate text-xs text-gray-500">{t.description || `Saved by ${t.byName}`}</span>
                </button>
                {t.mine || list.canApplyElsewhere ? <MiniBtn label={`Delete template ${t.name}`} danger onClick={() => { if (window.confirm(`Delete the template “${t.name}”?`)) void run(t.id, async () => { await post({ action: 'workspace_template_delete', id, key: t.id }); load(); }); }}><Trash2 size={15} aria-hidden /></MiniBtn> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {list?.departments.length ? (
        <>
          <Heading sub="Copies the layout only — never members, money, prayer requests or permissions">Copy another department’s layout</Heading>
          <div className="flex gap-2">
            <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} aria-label="Department to copy from" className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-2 text-sm">
              <option value="">Choose a department</option>
              {list.departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <button type="button" disabled={!copyFrom || Boolean(busy)} onClick={() => void run('copy', async () => {
              if (widgetCount(config) && !window.confirm('Replace the current layout? You can undo this.')) return;
              const r = await post({ action: 'workspace_copy_from', id, sourceId: copyFrom });
              commit({ ...r.config, theme: { ...r.config.theme, title: config.theme.title, subtitle: config.theme.subtitle, icon: config.theme.icon } });
              onDone('Layout copied — publish when ready');
            })} className="min-h-[42px] rounded-xl bg-[#0f3d2c] px-4 text-sm font-bold text-white disabled:opacity-40">Copy</button>
          </div>
        </>
      ) : null}

      <Heading sub="Saves the layout and text — not who can see cards">Save this layout as a template</Heading>
      {list && !list.ready ? <p className="text-xs text-amber-800">Saving templates needs the one-time database update.</p> : null}
      <div className="space-y-2">
        <TextInput label="Name" value={name} onChange={setName} max={60} placeholder="e.g. Service team" />
        <TextInput label="Description (optional)" value={desc} onChange={setDesc} max={200} />
        <button type="button" disabled={name.trim().length < 2 || Boolean(busy)} onClick={() => void run('save', async () => { await post({ action: 'workspace_template_save', id, name, description: desc, config }); setName(''); setDesc(''); load(); onDone('Template saved'); })} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#0f3d2c] text-sm font-bold text-[#0f3d2c] disabled:opacity-40">
          {busy === 'save' ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Save size={15} aria-hidden />} Save as template
        </button>
      </div>

      {list?.canApplyElsewhere && list.departments.length ? (
        <>
          <Heading sub="Church admins: becomes a draft in each one; their leaders review and publish. Departments with a draft already are skipped.">Apply this layout to other departments</Heading>
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-gray-200 p-2">
            {list.departments.map((x) => (
              <label key={x.id} className="flex min-h-[36px] items-center gap-2 text-sm">
                <input type="checkbox" checked={targets.includes(x.id)} onChange={() => setTargets((t) => (t.includes(x.id) ? t.filter((y) => y !== x.id) : [...t, x.id]))} className="h-4 w-4 accent-[#0f3d2c]" />
                {x.name}
              </label>
            ))}
          </div>
          <button type="button" disabled={!targets.length || Boolean(busy)} onClick={() => void run('apply', async () => {
            if (!window.confirm(`Put this layout into ${targets.length} department${targets.length === 1 ? '' : 's'} as a draft?`)) return;
            const r = await post({ action: 'workspace_template_apply_many', id, departmentIds: targets, config });
            setTargets([]);
            onDone(`Applied to ${r.applied.length}${r.skipped.length ? ` · skipped ${r.skipped.length} with a draft` : ''}`);
          })} className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#0f3d2c] text-sm font-bold text-white disabled:opacity-40">Apply to {targets.length || ''} selected</button>
        </>
      ) : null}
      {err ? <p role="alert" className="mt-3 text-xs text-red-700">{err}</p> : null}
    </div>
  );
}

/* ---- History */

function HistoryPanel({ commit, data, hasDraft, onDiscardDraft, onDone }: PanelProps) {
  const id = data.department.id;
  const [list, setList] = useState<{ id: string; version: number; note: string; at: string; byName: string }[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { post({ action: 'workspace_revisions', id }).then((r) => setList(r.revisions)).catch((e) => setErr((e as Error).message)); }, [id]);
  const fmt = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Kampala', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  return (
    <div>
      {hasDraft ? (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-bold text-amber-900">There is a saved draft</p>
          <p className="text-xs text-amber-800">Only people who customize can see it.</p>
          <button type="button" onClick={onDiscardDraft} className="mt-2 min-h-[40px] rounded-xl border border-amber-300 bg-white px-3 text-sm font-bold text-amber-900">Delete draft</button>
        </div>
      ) : null}
      <Heading sub="Restoring loads a version into the editor; publish to make it live">Published versions</Heading>
      {err ? <p className="text-xs text-red-700">{err}</p> : null}
      {!list && !err ? <p className="text-xs text-gray-400">Loading…</p> : null}
      {list && !list.length ? <p className="text-xs text-gray-500">No versions yet. Each time you publish, the version is kept here.</p> : null}
      <ul className="space-y-1.5">
        {(list || []).map((r, i) => (
          <li key={r.id} className="flex items-center gap-2 rounded-xl border border-gray-200 p-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#0d1a14]">Version {r.version}{i === 0 ? <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">Live</span> : null}</p>
              <p className="truncate text-xs text-gray-500">{fmt(r.at)} · {r.byName}{r.note ? ` · ${r.note}` : ''}</p>
            </div>
            <button type="button" disabled={Boolean(busy)} onClick={async () => {
              setBusy(r.id);
              try {
                const res = await post({ action: 'workspace_revision_get', id, revisionId: r.id });
                commit(res.config);
                onDone(`Version ${r.version} loaded — publish to restore it`);
              } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
            }} className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-gray-200 px-2.5 text-xs font-bold">
              {busy === r.id ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <RotateCcw size={13} aria-hidden />} Restore
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

