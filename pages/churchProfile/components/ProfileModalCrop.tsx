import React, { useEffect, useRef, useState } from 'react';
import { Camera, ZoomIn, ZoomOut, RotateCw, Check, X, Image as ImageIcon, AlertCircle } from 'lucide-react';
import { useChurch } from '../context/ChurchContext';

/**
 * Profile photo: choose, frame inside the circle, save (Dec 3 2026 rewrite).
 *
 * Fixes members who could not change their photo:
 *  - No more demo "Pastor Marcus" placeholder: it pointed at a file that doesn't exist in
 *    production, so tapping Save without choosing a photo silently failed.
 *  - Photos the phone can't open (e.g. HEIC on Android) now say so, instead of sending
 *    the raw file, which the server refused without telling anyone.
 *  - Big camera photos are shrunk on the phone first, and the saved photo now matches
 *    exactly what was inside the circle (no stretching).
 *  - Save waits for the church server; errors stay on screen so the member can retry.
 */

const PREVIEW_IMAGE = 320; // px: size of the image box in the preview (w-80)
const PREVIEW_CIRCLE = 224; // px: the gold circle (w-56)
const OUTPUT = 400; // px: saved photo (square JPEG, shown as a circle everywhere)
const MAX_SOURCE = 1600; // px: longest side kept from the chosen photo

type Loaded = { src: string; img: HTMLImageElement };

function loadImage(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('unreadable'));
    img.src = src;
  });
}

/** Read a chosen file and shrink it to a phone-friendly JPEG we know the browser can draw. */
async function prepareFile(file: File): Promise<Loaded> {
  if (file.size > 30 * 1024 * 1024) throw new Error('That photo is too large. Choose one under 30 MB.');
  const url = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await loadImage(url, false);
    } catch {
      throw new Error(
        'This phone can’t open that photo type (often HEIC). Take a screenshot of the photo and choose the screenshot, or pick a JPG or PNG.'
      );
    }
    const scale = Math.min(1, MAX_SOURCE / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not open that photo. Please try another one.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/jpeg', 0.9);
    return { src, img: await loadImage(src, false) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Draw exactly what sits inside the preview circle into a square JPEG. */
function renderCrop(img: HTMLImageElement, zoom: number, panX: number, panY: number, rotation: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT;
  canvas.height = OUTPUT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the photo.');
  const k = OUTPUT / PREVIEW_CIRCLE; // preview px -> output px
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, OUTPUT, OUTPUT);
  ctx.translate(OUTPUT / 2 + panX * k, OUTPUT / 2 + panY * k);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(zoom * k, zoom * k);
  // Same as the preview's object-cover square: centre square of the photo.
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const side = Math.min(w, h);
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, -PREVIEW_IMAGE / 2, -PREVIEW_IMAGE / 2, PREVIEW_IMAGE, PREVIEW_IMAGE);
  return canvas.toDataURL('image/jpeg', 0.88);
}

export const ProfileModalCrop: React.FC = () => {
  const { isCropAvatarOpen, setIsCropAvatarOpen, selectedMember, updateMemberAvatar } = useChurch();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [chosenNew, setChosenNew] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [rotation, setRotation] = useState<number>(0);
  const [busy, setBusy] = useState<'reading' | 'saving' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetFrame = () => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setRotation(0);
  };

  // Each time the window opens: start from the member's current photo (if it can be read).
  useEffect(() => {
    if (!isCropAvatarOpen) return;
    setError(null);
    setChosenNew(false);
    resetFrame();
    setLoaded(null);
    const current = String(selectedMember?.avatarUrl || '').trim();
    if (!/^(https:|data:image\/)/i.test(current)) return;
    let alive = true;
    loadImage(current, current.startsWith('https:'))
      .then((img) => alive && setLoaded({ src: current, img }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isCropAvatarOpen, selectedMember?.id, selectedMember?.avatarUrl]);

  if (!isCropAvatarOpen) return null;

  const close = () => {
    if (busy === 'saving') return;
    setIsCropAvatarOpen(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so choosing the same photo again still works
    if (!file) return;
    setError(null);
    setBusy('reading');
    try {
      const next = await prepareFile(file);
      setLoaded(next);
      setChosenNew(true);
      resetFrame();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that photo.');
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    if (!loaded) {
      fileInputRef.current?.click();
      return;
    }
    setError(null);
    setBusy('saving');
    try {
      let dataUrl: string;
      try {
        dataUrl = renderCrop(loaded.img, zoom, panX, panY, rotation);
      } catch {
        throw new Error('Could not prepare this photo. Tap “Choose photo” and pick it again.');
      }
      const result = await updateMemberAvatar(selectedMember.id, dataUrl);
      if (result.ok === false) throw new Error(result.error);
      setIsCropAvatarOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your photo. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const saveLabel = busy === 'saving' ? 'Saving…' : loaded ? 'Save photo' : 'Choose photo';

  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto border border-stone-200 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
          <div>
            <h3 className="font-semibold text-lg text-stone-900">Profile Photo</h3>
            <p className="text-xs text-stone-500">For {selectedMember.fullName} &middot; Church Directory</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Preview */}
          <div className="relative w-full h-72 bg-stone-900 rounded-xl overflow-hidden flex items-center justify-center">
            {loaded ? (
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{
                  transform: `translate(${panX}px, ${panY}px) scale(${zoom}) rotate(${rotation}deg)`,
                  transition: 'transform 0.05s ease-out',
                }}
              >
                <img src={loaded.src} alt="Your photo" className="max-w-none w-80 h-80 object-cover" />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative z-10 text-stone-300 text-sm flex flex-col items-center gap-2 px-6 py-4"
              >
                <ImageIcon className="w-8 h-8" />
                <span>{busy === 'reading' ? 'Opening your photo…' : 'Tap to choose a photo'}</span>
              </button>
            )}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-56 h-56 rounded-full border-2 border-[#C9A35A] shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] ring-2 ring-white/30" />
            </div>
          </div>

          {/* Choose photo — big and obvious */}
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy !== null}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border-2 border-[#1d372c] text-[#1d372c] font-semibold text-sm disabled:opacity-50"
          >
            <Camera className="w-4 h-4" />
            {busy === 'reading' ? 'Opening photo…' : loaded ? 'Choose a different photo' : 'Choose photo'}
          </button>

          {error ? (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Framing controls */}
          {loaded ? (
            <div className="space-y-3 bg-stone-50 p-4 rounded-xl border border-stone-200/80">
              <div className="flex items-center justify-between text-xs font-medium text-stone-700">
                <span className="flex items-center gap-1.5">
                  <ZoomIn className="w-3.5 h-3.5 text-stone-500" />
                  Zoom
                </span>
                <span className="font-mono text-stone-500 tabular-nums">{Math.round(zoom * 100)}%</span>
              </div>
              <div className="flex items-center gap-3">
                <ZoomOut className="w-4 h-4 text-stone-400" />
                <input
                  type="range"
                  min="0.7"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="w-full accent-[#1d372c] cursor-pointer"
                  aria-label="Zoom"
                />
                <ZoomIn className="w-4 h-4 text-stone-400" />
              </div>
              <div className="grid grid-cols-2 gap-4 pt-1">
                <label className="text-[11px] font-medium text-stone-500">
                  Left / right
                  <input
                    type="range"
                    min="-120"
                    max="120"
                    value={panX}
                    onChange={(e) => setPanX(parseInt(e.target.value, 10))}
                    className="w-full accent-[#1d372c] cursor-pointer"
                  />
                </label>
                <label className="text-[11px] font-medium text-stone-500">
                  Up / down
                  <input
                    type="range"
                    min="-120"
                    max="120"
                    value={panY}
                    onChange={(e) => setPanY(parseInt(e.target.value, 10))}
                    className="w-full accent-[#1d372c] cursor-pointer"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="text-xs text-stone-600 hover:text-stone-900 flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-stone-200"
                >
                  <RotateCw className="w-3 h-3" />
                  Rotate
                </button>
                <button type="button" onClick={resetFrame} className="text-xs text-stone-500 hover:text-stone-800 underline">
                  Reset
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-stone-50 border-t border-stone-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={close}
            disabled={busy === 'saving'}
            className="px-4 py-2.5 text-sm font-medium text-stone-600 hover:text-stone-900 rounded-lg hover:bg-stone-100 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={busy !== null || (Boolean(loaded) && !chosenNew && zoom === 1 && panX === 0 && panY === 0 && rotation === 0)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1d372c] hover:bg-[#12231c] rounded-lg shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
