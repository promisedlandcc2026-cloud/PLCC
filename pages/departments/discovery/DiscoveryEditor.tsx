/**
 * Customize the Ministry Discovery page (Dec 12 2026) — the page members who have not joined see.
 * Kept separate from the internal workspace: its own draft, its own publish. Live preview on the
 * left (exactly as a visitor sees it), settings on the right (a drawer on phones).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Palette,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { departmentsApi, type DepartmentDetail } from '../../../lib/departments';
import { BANNER_INFO, BANNER_PRESETS, bannerImage, embedSrc, type WorkspaceTheme } from '../../../lib/workspace';
import {
  CONTENT_SECTIONS,
  DISCOVERY_ICONS,
  DISCOVERY_LIMITS,
  SECTION_DEFAULT_TITLES,
  departmentImageUrl,
  type DiscoveryConfig,
  type DiscoverySection,
} from '../../../lib/discovery';
import { shrinkImage } from '../../../lib/imageShrink';
import DiscoveryPage, { BENEFIT_ICONS } from './DiscoveryPage';

const post = (body: Record<string, unknown>) => departmentsApi.post(body) as Promise<any>;

const LIVE_NOTE: Partial<Record<DiscoverySection['type'], string>> = {
  focus: 'Shows the department’s mission, core values and responsibilities. Add objectives below if you like.',
  leaders: 'Shows the department’s Head, Assistant Head, Secretary and Treasurer with their profile photos.',
  activities: 'Shows approved activities the department has made visible to the whole church.',
  join: 'The closing invitation with the Request to join button.',
};

export default function DiscoveryEditor({ data, onExit, onReload }: { data: DepartmentDetail; onExit: (reload: boolean, message?: string) => void; onReload: () => Promise<void> }) {
  const dv = data.discovery!;
  const d = data.department;
  const start = dv.draft?.config || dv.config;
  const [config, setConfig] = useState<DiscoveryConfig>(start);
  const [saved, setSaved] = useState(JSON.stringify(start));
  const [base, setBase] = useState({ version: dv.version, draftVersion: dv.draftVersion || 0 });
  const [hasDraft, setHasDraft] = useState(Boolean(dv.draft));
  const [preview, setPreview] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState<'' | 'draft' | 'publish' | 'discard'>('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<null | { message: string; retry: 'draft' | 'publish' }>(null);
  const [notice, setNotice] = useState('');
  const dirty = JSON.stringify(config) !== saved;

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const flash = (m: string) => { setNotice(m); window.setTimeout(() => setNotice(''), 2600); };

  const save = async (kind: 'draft' | 'publish', force = false) => {
    setBusy(kind);
    setError('');
    setConflict(null);
    try {
      if (kind === 'draft') {
        const r = await post({ action: 'discovery_save_draft', id: d.id, config: tidy(config), baseDraftVersion: base.draftVersion, force });
        setBase((b) => ({ ...b, draftVersion: r.draftVersion }));
        setSaved(JSON.stringify(config));
        setHasDraft(true);
        flash('Draft saved — visitors still see the published page');
      } else {
        await post({ action: 'discovery_publish', id: d.id, config: tidy(config), baseVersion: base.version, baseDraftVersion: base.draftVersion, force });
        setSaved(JSON.stringify(config));
        onExit(true, 'Discovery page published');
      }
    } catch (e) {
      const err = e as Error;
      if (/while you were editing/.test(err.message)) setConflict({ message: err.message, retry: kind });
      else setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const discard = async () => {
    if (!window.confirm('Delete the saved draft? The published Discovery page stays as it is.')) return;
    setBusy('discard');
    try {
      const r = await post({ action: 'discovery_discard_draft', id: d.id });
      setBase((b) => ({ ...b, draftVersion: r.draftVersion }));
      setHasDraft(false);
      setConfig(dv.config);
      setSaved(JSON.stringify(dv.config));
      flash('Draft deleted');
    } catch (e) { setError((e as Error).message); } finally { setBusy(''); }
  };

  const cancel = () => {
    if (dirty && !window.confirm('Leave without saving? Your unsaved changes will be lost.')) return;
    onExit(false);
  };

  const panel = <Panel config={config} setConfig={setConfig} data={data} hasDraft={hasDraft} onDiscard={() => void discard()} onClose={() => setDrawer(false)} />;

  return (
    <div className="pb-28">
      <div className="sticky top-0 z-40 border-b border-[#e6dfcc] bg-[#fbf9f3]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-2 px-3 py-2.5 sm:px-4">
          <div className="mr-auto min-w-0">
            <p className="truncate text-sm font-black text-[#0d1a14]">Customize Discovery page · {d.name}</p>
            <p className="truncate text-xs text-gray-500">{dirty ? 'Unsaved changes' : hasDraft ? 'Draft saved · not published yet' : dv.isDefault ? 'Default page · not customized yet' : 'Published'}</p>
          </div>
          <button type="button" onClick={() => setPreview((p) => !p)} aria-pressed={preview} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-sm font-bold ${preview ? 'border-[#0f3d2c] bg-[#0f3d2c] text-white' : 'border-gray-200 bg-white text-[#0d1a14]'}`}>
            <Eye size={15} aria-hidden /> <span className="hidden sm:inline">{preview ? 'Back to editing' : 'Preview as a visitor'}</span>
          </button>
          <button type="button" onClick={cancel} className="min-h-[40px] rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-gray-700">Cancel</button>
          <button type="button" disabled={Boolean(busy) || !dirty} onClick={() => void save('draft')} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0f3d2c] bg-white px-3 text-sm font-bold text-[#0f3d2c] disabled:opacity-40">
            {busy === 'draft' ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Save size={15} aria-hidden />} <span className="hidden sm:inline">Save draft</span>
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Publish the Discovery page? Everyone who opens ${d.name} without being a member will see it.`)) void save('publish'); }} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0f3d2c] px-4 text-sm font-bold text-white disabled:opacity-50">
            {busy === 'publish' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />} Publish
          </button>
        </div>
        {conflict ? (
          <div role="alert" className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3">
              <AlertTriangle size={17} className="shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">{conflict.message}</span>
              <button type="button" onClick={() => { if (window.confirm('Load the latest version? Unsaved changes will be lost.')) void onReload(); }} className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 font-bold">Load latest</button>
              <button type="button" onClick={() => { if (window.confirm('Replace their changes with yours?')) void save(conflict.retry, true); }} className="min-h-[36px] rounded-lg bg-amber-800 px-3 font-bold text-white">Overwrite with mine</button>
            </div>
          </div>
        ) : null}
        {error ? <p role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-center text-sm font-semibold text-red-800">{error}</p> : null}
        {!dv.ready ? <p className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">Saving needs a one-time database update (20261212120000_department_discovery.sql). You can try things out meanwhile.</p> : null}
      </div>

      <div className={`mx-auto max-w-[1500px] px-3 pt-5 sm:px-4 ${preview ? '' : 'lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6'}`}>
        <div className="min-w-0 overflow-hidden rounded-[28px] border border-[#e6dfcc] bg-[#f7f6f2]">
          <DiscoveryPage data={{ ...data, amIMember: false }} config={config} onJoin={async () => undefined} onOpenWorkspace={() => undefined} preview />
        </div>
        {!preview ? (
          <aside className="hidden lg:block" aria-label="Customize Discovery page">
            <div className="sticky top-[84px] max-h-[calc(100vh-100px)] overflow-y-auto rounded-[24px] border border-[#e6dfcc] bg-white shadow-[0_12px_40px_-20px_rgba(13,26,20,0.35)]">{panel}</div>
          </aside>
        ) : null}
      </div>

      {!preview ? (
        <>
          <button type="button" onClick={() => setDrawer(true)} className="fixed bottom-5 right-5 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0f3d2c] px-5 text-sm font-bold text-white shadow-xl lg:hidden">
            <Palette size={17} aria-hidden /> Edit page
          </button>
          {drawer ? (
            <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Customize Discovery page">
              <button type="button" aria-label="Close panel" className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
              <div className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[26px] bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:inset-x-auto sm:right-0 sm:top-0 sm:h-full sm:max-h-none sm:w-[440px] sm:rounded-none">{panel}</div>
            </div>
          ) : null}
        </>
      ) : null}

      {notice ? (
        <div role="status" className="fixed bottom-6 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0d1a14] px-5 py-3 text-sm font-bold text-white shadow-lg">
          <Check size={16} aria-hidden /> {notice}
        </div>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- panel */

const field = 'mt-1 w-full rounded-xl border border-gray-200 px-3 text-base text-[#0d1a14] focus:border-[#0f3d2c] focus:outline-none';

function Text({ label, value, onChange, max, placeholder, rows }: { label: string; value: string; onChange: (v: string) => void; max: number; placeholder?: string; rows?: number }) {
  return (
    <label className="block text-xs font-bold text-gray-600">
      {label}
      {rows ? <textarea value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} placeholder={placeholder} rows={rows} className={`${field} py-2`} /> : <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} placeholder={placeholder} className={`${field} min-h-[42px]`} />}
    </label>
  );
}

function Mini({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-30 ${danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-600 hover:bg-gray-100'}`}>{children}</button>
  );
}

function StringList({ items, onChange, max, placeholder, addLabel }: { items: string[]; onChange: (v: string[]) => void; max: number; placeholder: string; addLabel: string }) {
  return (
    <div className="space-y-1.5">
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-1">
          <input value={it} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} maxLength={DISCOVERY_LIMITS.listItem} placeholder={placeholder} aria-label={`${addLabel} ${i + 1}`} className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-base" />
          <Mini label="Move up" disabled={i === 0} onClick={() => { const n = [...items]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; onChange(n); }}><ArrowUp size={14} aria-hidden /></Mini>
          <Mini label="Remove" danger onClick={() => onChange(items.filter((_, k) => k !== i))}><Trash2 size={14} aria-hidden /></Mini>
        </div>
      ))}
      {items.length < max ? <button type="button" onClick={() => onChange([...items, ''])} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-gray-300 px-3 text-sm font-bold text-gray-600"><Plus size={15} aria-hidden /> {addLabel}</button> : null}
    </div>
  );
}

function Box({ id, title, sub, children, right, open, setOpen }: { id: string; title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode; open: string; setOpen: (id: string) => void }) {
  return (
    <div className="rounded-2xl border border-gray-200">
      <div className="flex items-center gap-1 pr-1">
        <button type="button" onClick={() => setOpen(open === id ? '' : id)} aria-expanded={open === id} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 px-3 text-left">
          <ChevronDown size={16} className={`shrink-0 transition-transform ${open === id ? '' : '-rotate-90'}`} aria-hidden />
          <span className="min-w-0">
            <span className="block truncate text-sm font-black text-[#0d1a14]">{title}</span>
            {sub ? <span className="block truncate text-xs text-gray-500">{sub}</span> : null}
          </span>
        </button>
        {right}
      </div>
      {open === id ? <div className="space-y-3 border-t border-gray-100 p-3">{children}</div> : null}
    </div>
  );
}

/** Leave out half-filled rows before saving (the server refuses them). */
function tidy(c: DiscoveryConfig): DiscoveryConfig {
  const t = (v?: string) => (v || '').trim();
  return {
    ...c,
    sections: c.sections.map((s) => ({
      ...s,
      ...(s.benefits ? { benefits: s.benefits.filter((b) => t(b.title)) } : {}),
      ...(s.testimonies ? { testimonies: s.testimonies.filter((x) => t(x.name) && t(x.text)) } : {}),
      ...(s.videos ? { videos: s.videos.filter((v) => t(v) && embedSrc(v)) } : {}),
      ...(s.objectives ? { objectives: s.objectives.filter((x) => t(x)) } : {}),
      ...(s.requirements ? { requirements: s.requirements.filter((x) => t(x)) } : {}),
    })),
  };
}

function Panel({ config, setConfig, data, hasDraft, onDiscard, onClose }: { config: DiscoveryConfig; setConfig: (c: DiscoveryConfig) => void; data: DepartmentDetail; hasDraft: boolean; onDiscard: () => void; onClose: () => void }) {
  const d = data.department;
  const h = config.hero;
  const [open, setOpen] = useState<string>('hero');
  const [uploading, setUploading] = useState('');
  const [err, setErr] = useState('');
  const bannerRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const setHero = (p: Partial<DiscoveryConfig['hero']>) => setConfig({ ...config, hero: { ...h, ...p } });
  const setSection = (id: string, p: Partial<DiscoverySection>) => setConfig({ ...config, sections: config.sections.map((s) => (s.id === id ? { ...s, ...p } : s)) });
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= config.sections.length) return;
    const n = [...config.sections];
    [n[i], n[j]] = [n[j], n[i]];
    setConfig({ ...config, sections: n });
  };
  const upload = async (file: File, kind: 'banner' | 'photo'): Promise<string | null> => {
    setErr('');
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { setErr('Choose a PNG, JPG or WebP picture.'); return null; }
    setUploading(kind);
    try {
      const r = await post({ action: 'discovery_photo_upload', id: d.id, kind, dataUrl: await shrinkImage(file) });
      return r.path as string;
    } catch (e) { setErr((e as Error).message); return null; } finally { setUploading(''); }
  };
  const gallery = config.sections.find((s) => s.type === 'gallery');

  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-black text-[#0d1a14]"><Palette size={20} className="text-[#b8862f]" aria-hidden /> Discovery page</h2>
          <p className="mt-1 text-xs text-gray-500">What members who haven’t joined {d.name} see. Leaders, activities, mission and the member count update by themselves.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close panel" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100 lg:hidden"><X size={18} aria-hidden /></button>
      </div>
      {hasDraft ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span>A saved draft is open here.</span>
          <button type="button" onClick={onDiscard} className="font-bold underline">Delete draft</button>
        </div>
      ) : null}
      {err ? <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p> : null}

      <div className="mt-4 space-y-2.5">
        <Box open={open} setOpen={setOpen} id="hero" title="Banner & welcome" sub="Headline, welcome message and picture">
          <Text label="Inspirational headline" value={h.headline || ''} onChange={(v) => setHero({ headline: v || undefined })} max={DISCOVERY_LIMITS.headline} placeholder={d.name} />
          <Text label="Welcome message" value={h.welcome || ''} onChange={(v) => setHero({ welcome: v || undefined })} max={DISCOVERY_LIMITS.welcome} placeholder={d.mission || 'A warm welcome to anyone thinking of joining'} rows={4} />
          <div>
            <p className="text-xs font-bold text-gray-600">Banner picture</p>
            {bannerImage({ banner: h.banner } as WorkspaceTheme) ? <img src={bannerImage({ banner: h.banner } as WorkspaceTheme)!} alt="" className="mt-1 h-20 w-full rounded-xl object-cover" /> : null}
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {BANNER_PRESETS.map((b) => {
                const on = h.banner.kind === 'preset' && h.banner.preset === b;
                const info = BANNER_INFO[b];
                return (
                  <button key={b} type="button" onClick={() => setHero({ banner: { kind: 'preset', preset: b } })} aria-pressed={on} className={`relative h-14 overflow-hidden rounded-xl border-2 text-[11px] font-bold text-white ${on ? 'border-[#0f3d2c]' : 'border-transparent'}`} style={{ background: b === 'gold' ? 'linear-gradient(135deg,#6e5219,#b8862f)' : d.color }}>
                    {info.image ? <img src={info.image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
                    <span className="absolute inset-x-0 bottom-0 bg-black/45 px-1 py-0.5">{info.label}</span>
                  </button>
                );
              })}
              <button type="button" disabled={Boolean(uploading)} onClick={() => bannerRef.current?.click()} className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed text-[11px] font-bold ${h.banner.kind === 'upload' ? 'border-[#0f3d2c] text-[#0f3d2c]' : 'border-gray-300 text-gray-600'}`}>
                {uploading === 'banner' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Upload size={16} aria-hidden />} {h.banner.kind === 'upload' ? 'Your picture' : 'Upload'}
              </button>
              <input ref={bannerRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const path = await upload(f, 'banner'); if (path) setHero({ banner: { kind: 'upload', path } }); }} />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Banner position">
              {(['top', 'center', 'bottom'] as const).map((p) => (
                <button key={p} type="button" role="radio" aria-checked={h.bannerPosition === p} onClick={() => setHero({ bannerPosition: p })} className={`min-h-[38px] rounded-xl border text-xs font-bold ${h.bannerPosition === p ? 'border-[#0f3d2c] bg-[#0f3d2c] text-white' : 'border-gray-200 text-gray-700'}`}>{p === 'center' ? 'Centre' : p[0].toUpperCase() + p.slice(1)}</button>
              ))}
            </div>
          </div>
          <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 text-sm font-bold text-gray-700">
            Show “Meet our leaders” button
            <input type="checkbox" checked={h.showLeadersButton} onChange={() => setHero({ showLeadersButton: !h.showLeadersButton })} className="h-5 w-5 accent-[#0f3d2c]" />
          </label>
        </Box>

        <p className="px-1 pt-2 text-[10px] font-black uppercase tracking-[0.16em] text-gray-400">Sections · in page order</p>
        {config.sections.map((s, i) => {
          const empty = CONTENT_SECTIONS.includes(s.type) && !(s.benefits?.length || s.photos?.length || s.videos?.length || s.testimonies?.length || s.requirements?.length || s.commitment);
          return (
            <Box
              key={s.id}
              open={open}
              setOpen={setOpen}
              id={s.id}
              title={s.title || SECTION_DEFAULT_TITLES[s.type]}
              sub={s.hidden ? 'Hidden' : empty ? 'Hidden until you add something' : undefined}
              right={(
                <>
                  <Mini label="Move section up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} aria-hidden /></Mini>
                  <Mini label="Move section down" disabled={i === config.sections.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} aria-hidden /></Mini>
                  <Mini label={s.hidden ? 'Show section' : 'Hide section'} onClick={() => setSection(s.id, { hidden: !s.hidden })}>{s.hidden ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}</Mini>
                </>
              )}
            >
              <Text label="Heading" value={s.title || ''} onChange={(v) => setSection(s.id, { title: v || undefined })} max={DISCOVERY_LIMITS.title} placeholder={SECTION_DEFAULT_TITLES[s.type]} />
              {s.type !== 'join' ? <Text label="Short introduction (optional)" value={s.intro || ''} onChange={(v) => setSection(s.id, { intro: v || undefined })} max={DISCOVERY_LIMITS.intro} /> : null}
              {LIVE_NOTE[s.type] ? <p className="rounded-xl bg-[#f7f6f2] p-3 text-xs text-gray-600">{LIVE_NOTE[s.type]}</p> : null}

              {s.type === 'purpose' ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-600">Reasons to join · up to {DISCOVERY_LIMITS.benefits}</p>
                  {(s.benefits || []).map((b, k) => (
                    <div key={k} className="space-y-1.5 rounded-xl border border-gray-200 p-2.5">
                      <div className="flex items-center gap-1">
                        <input value={b.title} onChange={(e) => setSection(s.id, { benefits: s.benefits!.map((x, j) => (j === k ? { ...x, title: e.target.value } : x)) })} maxLength={DISCOVERY_LIMITS.benefitTitle} placeholder="e.g. Grow in prayer" aria-label="Benefit title" className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-base font-bold" />
                        <Mini label="Remove" danger onClick={() => setSection(s.id, { benefits: s.benefits!.filter((_, j) => j !== k) })}><Trash2 size={14} aria-hidden /></Mini>
                      </div>
                      <textarea value={b.text} onChange={(e) => setSection(s.id, { benefits: s.benefits!.map((x, j) => (j === k ? { ...x, text: e.target.value } : x)) })} maxLength={DISCOVERY_LIMITS.benefitText} rows={2} placeholder="A sentence about it" aria-label="Benefit text" className="w-full rounded-lg border border-gray-200 p-2 text-base" />
                      <div className="flex flex-wrap gap-1">
                        {DISCOVERY_ICONS.map((ic) => {
                          const I = BENEFIT_ICONS[ic];
                          return <button key={ic} type="button" onClick={() => setSection(s.id, { benefits: s.benefits!.map((x, j) => (j === k ? { ...x, icon: ic } : x)) })} aria-label={ic} aria-pressed={b.icon === ic} className={`flex h-8 w-8 items-center justify-center rounded-lg border ${b.icon === ic ? 'border-[#0f3d2c] bg-[#0f3d2c] text-white' : 'border-gray-200 text-gray-600'}`}><I size={15} aria-hidden /></button>;
                        })}
                      </div>
                    </div>
                  ))}
                  {(s.benefits?.length || 0) < DISCOVERY_LIMITS.benefits ? <button type="button" onClick={() => setSection(s.id, { benefits: [...(s.benefits || []), { title: '', text: '', icon: 'Sparkles' }] })} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-gray-300 px-3 text-sm font-bold text-gray-600"><Plus size={15} aria-hidden /> Add a reason</button> : null}
                </div>
              ) : null}

              {s.type === 'gallery' && gallery ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-600">Photos · up to {DISCOVERY_LIMITS.photos}</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(s.photos || []).map((p, k) => (
                      <div key={p.path} className="relative">
                        <img src={departmentImageUrl(p.path) || ''} alt="" className="h-20 w-full rounded-lg object-cover" />
                        <button type="button" onClick={() => setSection(s.id, { photos: s.photos!.filter((_, j) => j !== k) })} aria-label="Remove photo" className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"><X size={14} aria-hidden /></button>
                        <input value={p.caption} onChange={(e) => setSection(s.id, { photos: s.photos!.map((x, j) => (j === k ? { ...x, caption: e.target.value } : x)) })} maxLength={DISCOVERY_LIMITS.caption} placeholder="Caption" aria-label="Photo caption" className="mt-1 min-h-[34px] w-full rounded-md border border-gray-200 px-1.5 text-xs" />
                      </div>
                    ))}
                    {(s.photos?.length || 0) < DISCOVERY_LIMITS.photos ? (
                      <button type="button" disabled={Boolean(uploading)} onClick={() => photoRef.current?.click()} className="flex h-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-[11px] font-bold text-gray-600">
                        {uploading === 'photo' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <ImagePlus size={18} aria-hidden />} Add photo
                      </button>
                    ) : null}
                  </div>
                  <input ref={photoRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const path = await upload(f, 'photo'); if (path) setSection(s.id, { photos: [...(s.photos || []), { path, caption: '' }] }); }} />
                  <p className="pt-2 text-xs font-bold text-gray-600">Videos · YouTube, Vimeo or Google Drive links · up to {DISCOVERY_LIMITS.videos}</p>
                  <StringList items={s.videos || []} onChange={(v) => setSection(s.id, { videos: v })} max={DISCOVERY_LIMITS.videos} placeholder="https://www.youtube.com/watch?v=…" addLabel="Add video" />
                  {(s.videos || []).some((v) => v && !embedSrc(v)) ? <p className="text-xs text-red-700">Only YouTube, Vimeo, Spotify and Google links can be shown.</p> : null}
                </div>
              ) : null}

              {s.type === 'focus' ? (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-gray-600">Ministry objectives (optional)</p>
                  <StringList items={s.objectives || []} onChange={(v) => setSection(s.id, { objectives: v })} max={DISCOVERY_LIMITS.list} placeholder="e.g. Cover every service in prayer" addLabel="Add objective" />
                </div>
              ) : null}

              {s.type === 'testimonies' ? (
                <div className="space-y-2">
                  <p className="text-xs text-gray-500">Only add testimonies the person has agreed to share.</p>
                  {(s.testimonies || []).map((t, k) => (
                    <div key={k} className="space-y-1.5 rounded-xl border border-gray-200 p-2.5">
                      <div className="flex gap-1">
                        <input value={t.name} onChange={(e) => setSection(s.id, { testimonies: s.testimonies!.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)) })} maxLength={DISCOVERY_LIMITS.testimonyName} placeholder="Name" aria-label="Name" className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-gray-200 px-2 text-base" />
                        <Mini label="Remove" danger onClick={() => setSection(s.id, { testimonies: s.testimonies!.filter((_, j) => j !== k) })}><Trash2 size={14} aria-hidden /></Mini>
                      </div>
                      <input value={t.role} onChange={(e) => setSection(s.id, { testimonies: s.testimonies!.map((x, j) => (j === k ? { ...x, role: e.target.value } : x)) })} maxLength={DISCOVERY_LIMITS.testimonyRole} placeholder="e.g. Member since 2024 (optional)" aria-label="Role" className="min-h-[40px] w-full rounded-lg border border-gray-200 px-2 text-base" />
                      <textarea value={t.text} onChange={(e) => setSection(s.id, { testimonies: s.testimonies!.map((x, j) => (j === k ? { ...x, text: e.target.value } : x)) })} maxLength={DISCOVERY_LIMITS.testimonyText} rows={3} placeholder="Their testimony" aria-label="Testimony" className="w-full rounded-lg border border-gray-200 p-2 text-base" />
                    </div>
                  ))}
                  {(s.testimonies?.length || 0) < DISCOVERY_LIMITS.testimonies ? <button type="button" onClick={() => setSection(s.id, { testimonies: [...(s.testimonies || []), { name: '', role: '', text: '' }] })} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-gray-300 px-3 text-sm font-bold text-gray-600"><Plus size={15} aria-hidden /> Add testimony</button> : null}
                </div>
              ) : null}

              {s.type === 'expect' ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-600">Membership requirements</p>
                  <StringList items={s.requirements || []} onChange={(v) => setSection(s.id, { requirements: v })} max={DISCOVERY_LIMITS.list} placeholder="e.g. Attend the monthly team meeting" addLabel="Add requirement" />
                  <Text label="Commitment (optional)" value={s.commitment || ''} onChange={(v) => setSection(s.id, { commitment: v || undefined })} max={DISCOVERY_LIMITS.commitment} rows={3} placeholder="What serving here asks of you each week or month" />
                </div>
              ) : null}

              {s.type === 'join' ? (
                <Text label="Invitation message" value={s.message || ''} onChange={(v) => setSection(s.id, { message: v || undefined })} max={DISCOVERY_LIMITS.message} rows={3} placeholder={`Ready to serve with ${d.name}? Send a request and the department’s leaders will welcome you in.`} />
              ) : null}
            </Box>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-gray-400">Sections with nothing in them are never shown to visitors. Empty rows are left out when saving.</p>
    </div>
  );
}
