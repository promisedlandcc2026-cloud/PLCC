/**
 * Event Appearance section of the Create / Edit event form (Dec 12 2026).
 * Two optional images per event — Hero Banner (2400 × 400) and Featured Event Image (1200 × 600) —
 * with upload, drag and drop, crop / reposition, replace, remove, a reusable media library,
 * and a live desktop / mobile preview of the public signup page.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crop,
  Eye,
  Image as ImageIcon,
  Images,
  Loader2,
  Monitor,
  Move,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getAuthHeaders } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import {
  ARTWORK_SLOTS,
  MAX_SOURCE_FILE_BYTES,
  MAX_ZOOM,
  MIN_ZOOM,
  ORIGINAL_MAX_EDGE,
  lowResolutionNote,
  type ArtworkImage,
  type ArtworkSlot,
  type EventAppearance,
} from '../../api/_utils/eventAppearance';
import { ArtworkImg, EventSignupHeader, useElementWidth } from './EventArtwork';

type LibraryItem = { id: string; url: string; kind?: string; width?: number | null; height?: number | null; file_name?: string | null };

export type AppearancePreviewInfo = {
  title: string;
  dateLabel: string;
  timeLabel: string;
  location?: string;
  description?: string;
  signupOpen: boolean;
};

const SLOTS: ArtworkSlot[] = ['hero', 'featured'];

/** Read a picked file, shrink it to a sensible original (mobile data), and upload it. */
async function prepareAndUpload(
  file: File,
  slot: ArtworkSlot
): Promise<{ url: string; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file (JPG, PNG or WebP).');
  if (file.size > MAX_SOURCE_FILE_BYTES) throw new Error('That image is over 15 MB. Please choose a smaller one.');

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('That file could not be opened as an image.'));
      el.src = objectUrl;
    });
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    if (!nw || !nh) throw new Error('That file could not be opened as an image.');
    const scale = Math.min(1, ORIGINAL_MAX_EDGE / Math.max(nw, nh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(nw * scale);
    canvas.height = Math.round(nh * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Your browser could not prepare the image.');
    ctx.fillStyle = '#1d372c'; // transparent PNG corners become PLCC green, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);

    const headers = await getAuthHeaders();
    const res = await fetch('/api/vault?resource=events&subResource=upload-image', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        imageBase64: dataUrl,
        contentType: 'image/jpeg',
        kind: slot,
        width: canvas.width,
        height: canvas.height,
        fileName: file.name,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (data?.ok && data?.url) return { url: data.url, width: canvas.width, height: canvas.height };

    // Same fallback the calendar photo uses: the shared storage bucket.
    if (supabase) {
      const blob = await (await fetch(dataUrl)).blob();
      const path = `events/appearance/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
      const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (!error) {
        const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
        if (pub?.publicUrl) return { url: pub.publicUrl, width: canvas.width, height: canvas.height };
      }
    }
    throw new Error(data?.error || 'Upload failed. Please try again.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/* ------------------------------------------------------------------ */
/* Cropper: drag to reposition, zoom to crop. Saves focal point + zoom. */
/* ------------------------------------------------------------------ */

const Cropper: React.FC<{
  slot: ArtworkSlot;
  image: ArtworkImage;
  onCancel: () => void;
  onApply: (img: ArtworkImage) => void;
}> = ({ slot, image, onCancel, onApply }) => {
  const spec = ARTWORK_SLOTS[slot];
  const [draft, setDraft] = useState<ArtworkImage>({ ...image });
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(
    image.width && image.height ? { w: image.width, h: image.height } : null
  );
  const [frameRef, frameW] = useElementWidth<HTMLDivElement>(600);
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);

  const frameH = frameW / spec.ratio;
  const pixelsPerPercent = (axis: 'x' | 'y') => {
    if (!natural) return 0;
    const s = Math.max(frameW / natural.w, frameH / natural.h);
    const overflow = axis === 'x' ? natural.w * s - frameW : natural.h * s - frameH;
    const size = axis === 'x' ? frameW : frameH;
    return (size * (draft.zoom - 1) + draft.zoom * overflow) / 100;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, startX: draft.x, startY: draft.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const px = pixelsPerPercent('x');
    const py = pixelsPerPercent('y');
    setDraft((prev) => ({
      ...prev,
      x: px > 0.01 ? Math.min(100, Math.max(0, d.startX - (e.clientX - d.x) / px)) : prev.x,
      y: py > 0.01 ? Math.min(100, Math.max(0, d.startY - (e.clientY - d.y) / py)) : prev.y,
    }));
  };
  const endDrag = () => {
    drag.current = null;
  };
  const setZoom = (z: number) =>
    setDraft((prev) => ({ ...prev, zoom: Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100 }));
  const nudge = (dx: number, dy: number) =>
    setDraft((prev) => ({
      ...prev,
      x: Math.min(100, Math.max(0, prev.x + dx)),
      y: Math.min(100, Math.max(0, prev.y + dy)),
    }));
  const round = (img: ArtworkImage): ArtworkImage => ({
    ...img,
    x: Math.round(img.x * 10) / 10,
    y: Math.round(img.y * 10) / 10,
    width: natural?.w ?? img.width ?? null,
    height: natural?.h ?? img.height ?? null,
  });
  const soft = lowResolutionNote({ ...draft, width: natural?.w, height: natural?.h }, slot);

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={`Crop ${spec.label}`}>
      <div className="bg-white w-full max-w-3xl rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h4 className="text-lg font-black text-[#0d1a14]">Crop &amp; reposition · {spec.label}</h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Drag the picture to move it. Zoom to crop tighter. Shape: {spec.width} × {spec.height} px.
            </p>
          </div>
          <button type="button" onClick={onCancel} className="p-2.5 text-gray-400 hover:text-[#1d372c] rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <div
            ref={frameRef}
            className="relative w-full rounded-xl overflow-hidden cursor-grab active:cursor-grabbing touch-none ring-2 ring-[#C9A35A] bg-[#1d372c]"
            style={{ aspectRatio: String(spec.ratio) }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            data-testid="appearance-crop-frame"
          >
            <img
              src={draft.url}
              alt=""
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                if (el.naturalWidth && el.naturalHeight) setNatural({ w: el.naturalWidth, h: el.naturalHeight });
              }}
              className="absolute inset-0 select-none pointer-events-none"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: `${draft.x}% ${draft.y}%`,
                transform: draft.zoom === 1 ? 'none' : `scale(${draft.zoom})`,
                transformOrigin: `${draft.x}% ${draft.y}%`,
              }}
            />
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="border border-white/20" />
              ))}
            </div>
            <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white">
              <Move size={12} /> Drag to move
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setZoom(draft.zoom - 0.1)} className="p-2.5 rounded-xl border border-gray-200 text-gray-600 min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Zoom out">
              <ZoomOut size={18} />
            </button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.01}
              value={draft.zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 min-w-[140px] accent-[#1d372c]"
              aria-label="Zoom"
            />
            <button type="button" onClick={() => setZoom(draft.zoom + 0.1)} className="p-2.5 rounded-xl border border-gray-200 text-gray-600 min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Zoom in">
              <ZoomIn size={18} />
            </button>
            <span className="text-xs font-bold text-gray-500 tabular-nums w-12 text-right">{Math.round(draft.zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, x: 50, y: 50, zoom: 1 }))}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 min-h-[44px]"
            >
              <RotateCcw size={14} /> Reset
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
            <span className="font-semibold">Fine-tune:</span>
            {[
              ['←', -2, 0, 'Move left'],
              ['→', 2, 0, 'Move right'],
              ['↑', 0, -2, 'Move up'],
              ['↓', 0, 2, 'Move down'],
            ].map(([label, dx, dy, aria]) => (
              <button
                key={String(aria)}
                type="button"
                aria-label={String(aria)}
                onClick={() => nudge(Number(dx), Number(dy))}
                className="w-10 h-10 rounded-lg border border-gray-200 font-bold text-gray-600"
              >
                {label}
              </button>
            ))}
          </div>

          {slot === 'hero' && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">On phones the banner is taller — this is what shows</p>
              <div className="w-[260px] max-w-full">
                <ArtworkImg slot="hero" image={draft} className="w-full h-[88px] rounded-lg" />
              </div>
            </div>
          )}
          {soft && <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">{soft}</p>}
        </div>
        <div className="px-5 py-4 border-t border-gray-100 flex flex-col-reverse sm:flex-row gap-2">
          <button type="button" onClick={onCancel} className="sm:px-5 py-3 text-sm font-bold text-gray-500 min-h-[44px]">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply(round(draft))}
            className="flex-1 py-3 rounded-xl bg-[#1d372c] text-amber-50 text-sm font-bold min-h-[44px]"
            data-testid="appearance-crop-apply"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Media library                                                       */
/* ------------------------------------------------------------------ */

const MediaLibrary: React.FC<{
  slot: ArtworkSlot;
  onClose: () => void;
  onPick: (item: LibraryItem) => void;
  onUpload: (file: File) => void;
}> = ({ slot, onClose, onPick, onUpload }) => {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | ArtworkSlot>('all');
  const spec = ARTWORK_SLOTS[slot];

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/vault?resource=events&subResource=media-library', { headers });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load the media library');
        setItems(Array.isArray(data.items) ? data.items : []);
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Could not load the media library');
          setItems([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = (items || []).filter((i) => filter === 'all' || i.kind === filter || i.kind === 'general');

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Media library">
      <div className="bg-white w-full max-w-3xl rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
          <div>
            <h4 className="text-lg font-black text-[#0d1a14]">Media library</h4>
            <p className="text-xs text-gray-500 mt-0.5">Pick artwork used before, for the {spec.label}.</p>
          </div>
          <button type="button" onClick={onClose} className="p-2.5 text-gray-400 hover:text-[#1d372c] rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="px-5 pt-4 flex flex-wrap items-center gap-2">
          {([
            ['all', 'All'],
            ['hero', 'Banners'],
            ['featured', 'Featured'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold min-h-[36px] ${
                filter === key ? 'bg-[#1d372c] text-amber-50' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {label}
            </button>
          ))}
          <label className="ml-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-bold text-[#1d372c] cursor-pointer min-h-[40px]">
            <UploadCloud size={15} /> Upload new
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) onUpload(f);
              }}
            />
          </label>
        </div>
        <div className="p-5 overflow-y-auto">
          {items === null ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="animate-spin text-[#1d372c]" size={26} />
            </div>
          ) : shown.length === 0 ? (
            <div className="py-12 text-center">
              <Images className="mx-auto text-gray-300" size={30} />
              <p className="mt-2 text-sm font-semibold text-gray-600">{error || 'No saved artwork yet.'}</p>
              <p className="text-xs text-gray-400 mt-1">Images you upload for any event are kept here to use again.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {shown.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPick(item)}
                  className="group text-left rounded-xl overflow-hidden border border-gray-100 hover:ring-2 hover:ring-[#C9A35A] focus:ring-2 focus:ring-[#C9A35A] outline-none"
                >
                  <div className="aspect-[2/1] bg-gray-100 overflow-hidden">
                    <img src={item.url} alt={item.file_name || ''} loading="lazy" className="w-full h-full object-cover" />
                  </div>
                  <div className="px-2.5 py-1.5 text-[11px] text-gray-500 truncate">
                    {item.kind === 'hero' ? 'Banner' : item.kind === 'featured' ? 'Featured' : 'Image'}
                    {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Live preview                                                        */
/* ------------------------------------------------------------------ */

const ScaledFrame: React.FC<{ frameWidth: number; frameHeight: number; children: React.ReactNode }> = ({
  frameWidth,
  frameHeight,
  children,
}) => {
  const [boxRef, boxW] = useElementWidth<HTMLDivElement>(400);
  const scale = Math.min(1, boxW / frameWidth);
  return (
    <div ref={boxRef} className="w-full">
      <div className="mx-auto overflow-hidden" style={{ width: frameWidth * scale, height: frameHeight * scale }}>
        <div style={{ width: frameWidth, height: frameHeight, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {children}
        </div>
      </div>
    </div>
  );
};

export const AppearancePreview: React.FC<{ appearance: EventAppearance; info: AppearancePreviewInfo }> = ({ appearance, info }) => {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const desktop = device === 'desktop';
  return (
    <div className="rounded-2xl border border-[#C9A35A]/30 bg-[#f6f1e6]/60 p-3 sm:p-4" data-testid="appearance-preview">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="inline-flex items-center gap-2 text-sm font-black text-[#1d372c]">
          <Eye size={16} /> Live preview
          <span className="text-[11px] font-medium text-gray-500">Signup page, before you save</span>
        </p>
        <div className="bg-white border border-gray-200 p-1 rounded-xl flex">
          {([
            ['desktop', Monitor, 'Desktop'],
            ['mobile', Smartphone, 'Mobile'],
          ] as const).map(([key, Icon, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setDevice(key)}
              aria-pressed={device === key}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold min-h-[36px] ${
                device === key ? 'bg-[#1d372c] text-amber-50' : 'text-gray-500'
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      </div>
      <ScaledFrame frameWidth={desktop ? 1100 : 390} frameHeight={desktop ? 560 : 700}>
        <div
          className={`h-full bg-[#F7F5F2] overflow-hidden ${desktop ? 'rounded-xl' : 'rounded-[2rem] border-[6px] border-[#0d1a14]'}`}
          aria-hidden
        >
          <EventSignupHeader
            preview
            appearance={appearance}
            name={info.title}
            dateLabel={info.dateLabel}
            timeLabel={info.timeLabel}
            location={info.location}
            description={info.description}
            signupOpen={info.signupOpen}
          />
          <div className={desktop ? 'max-w-4xl mx-auto px-6 mt-5' : 'px-3 mt-4'}>
            <div className="bg-white rounded-2xl border border-black/5 p-5 space-y-3">
              <div className="h-3 w-24 rounded bg-gray-200" />
              <div className="h-10 rounded-xl bg-gray-100" />
              <div className="h-3 w-32 rounded bg-gray-200" />
              <div className="h-10 rounded-xl bg-gray-100" />
            </div>
          </div>
        </div>
      </ScaledFrame>
      {!info.signupOpen && (
        <p className="mt-2 text-[11px] text-gray-500">
          Turn on <span className="font-bold">Create signup page</span> below to publish a signup page for this event.
        </p>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* The section                                                         */
/* ------------------------------------------------------------------ */

export const EventAppearanceEditor: React.FC<{
  value: EventAppearance;
  onChange: (next: EventAppearance) => void;
  previewInfo: AppearancePreviewInfo;
  onBusyChange?: (busy: boolean) => void;
  notify?: (message: string, type?: 'success' | 'info') => void;
}> = ({ value, onChange, previewInfo, onBusyChange, notify }) => {
  const [busySlot, setBusySlot] = useState<ArtworkSlot | null>(null);
  const [slotError, setSlotError] = useState<Partial<Record<ArtworkSlot, string>>>({});
  const [dragOver, setDragOver] = useState<ArtworkSlot | null>(null);
  const [cropping, setCropping] = useState<{ slot: ArtworkSlot; image: ArtworkImage } | null>(null);
  const [library, setLibrary] = useState<ArtworkSlot | null>(null);
  const [showPreview, setShowPreview] = useState(true);
  const fileInputs = useRef<Partial<Record<ArtworkSlot, HTMLInputElement | null>>>({});
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    onBusyChange?.(busySlot !== null);
  }, [busySlot, onBusyChange]);

  const setSlot = useCallback(
    (slot: ArtworkSlot, image: ArtworkImage | null) => {
      onChange({ ...valueRef.current, [slot]: image });
    },
    [onChange]
  );

  const handleFile = async (slot: ArtworkSlot, file?: File | null) => {
    if (!file) return;
    setSlotError((e) => ({ ...e, [slot]: undefined }));
    setBusySlot(slot);
    try {
      const up = await prepareAndUpload(file, slot);
      const image: ArtworkImage = { url: up.url, x: 50, y: 50, zoom: 1, width: up.width, height: up.height };
      setSlot(slot, image);
      setLibrary(null);
      // Straight into framing so the crop is right the first time.
      setCropping({ slot, image });
      notify?.(`${ARTWORK_SLOTS[slot].label} uploaded`);
    } catch (err: any) {
      setSlotError((e) => ({ ...e, [slot]: err?.message || 'Upload failed' }));
    } finally {
      setBusySlot(null);
    }
  };

  return (
    <section className="rounded-2xl border border-[#1d372c]/12 bg-white p-4 space-y-4" aria-labelledby="event-appearance-title" data-testid="event-appearance">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 id="event-appearance-title" className="inline-flex items-center gap-2 text-sm font-black text-[#0d1a14]">
            <ImageIcon size={16} className="text-[#C9A35A]" /> Event Appearance
          </h4>
          <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">
            Optional. Shown on the public signup page and the Event RSVP dashboard. Leave empty to use PLCC artwork.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPreview((v) => !v)}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold text-[#1d372c] min-h-[40px]"
          aria-expanded={showPreview}
        >
          <Eye size={14} /> {showPreview ? 'Hide preview' : 'Preview'}
        </button>
      </div>

      {SLOTS.map((slot) => {
        const spec = ARTWORK_SLOTS[slot];
        const image = value[slot];
        const busy = busySlot === slot;
        const soft = image ? lowResolutionNote(image, slot) : null;
        return (
          <div key={slot} className="space-y-2" data-testid={`appearance-slot-${slot}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-xs font-bold text-[#0d1a14]">
                {spec.label} <span className="font-medium text-gray-400">(optional)</span>
              </p>
              <p className="text-[11px] text-gray-400">
                Recommended {spec.width} × {spec.height} px
              </p>
            </div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                if (dragOver !== slot) setDragOver(slot);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                void handleFile(slot, e.dataTransfer.files?.[0]);
              }}
              className={`relative rounded-xl overflow-hidden transition-shadow ${slot === 'featured' ? 'max-w-[360px]' : ''} ${
                dragOver === slot ? 'ring-4 ring-[#C9A35A]/60' : ''
              }`}
            >
              {image ? (
                <button
                  type="button"
                  onClick={() => setCropping({ slot, image })}
                  className="block w-full text-left group"
                  aria-label={`Adjust ${spec.label}`}
                >
                  <ArtworkImg slot={slot} image={image} className="w-full rounded-xl" style={{ aspectRatio: String(spec.ratio) }} />
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-emerald-700 shadow-sm">
                    ✓ Uploaded
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputs.current[slot]?.click()}
                  className="relative block w-full text-left"
                  aria-label={`Upload ${spec.label}`}
                >
                  <ArtworkImg slot={slot} className="w-full rounded-xl opacity-75" style={{ aspectRatio: String(spec.ratio) }} />
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-white/70 bg-[#0d1a14]/35 px-3 text-center text-white">
                    <UploadCloud size={22} />
                    <span className="text-xs font-bold">Drag &amp; drop or click to upload</span>
                    <span className="text-[11px] font-medium text-white/85">Using PLCC default artwork</span>
                  </span>
                </button>
              )}
              {busy && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/75 rounded-xl">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-[#1d372c]">
                    <Loader2 size={16} className="animate-spin" /> Uploading…
                  </span>
                </div>
              )}
            </div>
            <input
              ref={(el) => {
                fileInputs.current[slot] = el;
              }}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                void handleFile(slot, f);
              }}
            />
            <div className="flex flex-wrap gap-2">
              {image && (
                <button type="button" disabled={busy} onClick={() => setCropping({ slot, image })} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-bold text-[#1d372c] min-h-[40px] disabled:opacity-50">
                  <Crop size={14} /> Crop &amp; reposition
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => fileInputs.current[slot]?.click()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-bold text-[#1d372c] min-h-[40px] disabled:opacity-50">
                {image ? <RefreshCw size={14} /> : <UploadCloud size={14} />} {image ? 'Replace' : 'Upload'}
              </button>
              <button type="button" disabled={busy} onClick={() => setLibrary(slot)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-bold text-[#1d372c] min-h-[40px] disabled:opacity-50">
                <Images size={14} /> Media library
              </button>
              {image && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSlot(slot, null);
                    notify?.(`${spec.label} removed — PLCC artwork will show`, 'info');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-100 text-xs font-bold text-red-600 hover:bg-red-50 min-h-[40px] disabled:opacity-50"
                >
                  <Trash2 size={14} /> Remove
                </button>
              )}
            </div>
            {soft && <p className="text-[11px] font-medium text-amber-800">{soft}</p>}
            {slotError[slot] && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {slotError[slot]}
              </p>
            )}
          </div>
        );
      })}

      {showPreview && <AppearancePreview appearance={value} info={previewInfo} />}

      {cropping && (
        <Cropper
          slot={cropping.slot}
          image={cropping.image}
          onCancel={() => setCropping(null)}
          onApply={(img) => {
            setSlot(cropping.slot, img);
            setCropping(null);
          }}
        />
      )}
      {library && (
        <MediaLibrary
          slot={library}
          onClose={() => setLibrary(null)}
          onUpload={(file) => void handleFile(library, file)}
          onPick={(item) => {
            const image: ArtworkImage = {
              url: item.url,
              x: 50,
              y: 50,
              zoom: 1,
              width: item.width ?? null,
              height: item.height ?? null,
            };
            const slot = library;
            setSlot(slot, image);
            setLibrary(null);
            setCropping({ slot, image });
          }}
        />
      )}
    </section>
  );
};

export default EventAppearanceEditor;
