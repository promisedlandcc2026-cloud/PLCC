/**
 * Profile photos sometimes come with white (or empty) borders baked into the picture, so the face
 * sits off-centre in a round frame. This trims those borders in the browser and returns a square,
 * centred copy. Falls back to the original address if the picture can't be read (Dec 12 2026).
 */
import { useEffect, useState } from 'react';

const cache = new Map<string, string>();

/** Is this pixel part of a plain border (near-white, or transparent)? */
function blank(d: Uint8ClampedArray, i: number): boolean {
  return d[i + 3] < 24 || (d[i] > 232 && d[i + 1] > 232 && d[i + 2] > 232);
}

export function trimAvatar(img: HTMLImageElement, size = 320): string | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) return null;
  const scan = document.createElement('canvas');
  const scale = Math.min(1, 400 / Math.max(w, h));
  scan.width = Math.max(1, Math.round(w * scale));
  scan.height = Math.max(1, Math.round(h * scale));
  const ctx = scan.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, scan.width, scan.height);
  const { data } = ctx.getImageData(0, 0, scan.width, scan.height);
  const W = scan.width;
  const H = scan.height;
  // A row/column counts as border when almost all of it is blank.
  const rowBlank = (y: number) => { let n = 0; for (let x = 0; x < W; x += 1) if (blank(data, (y * W + x) * 4)) n += 1; return n / W > 0.97; };
  const colBlank = (x: number) => { let n = 0; for (let y = 0; y < H; y += 1) if (blank(data, (y * W + x) * 4)) n += 1; return n / H > 0.97; };
  let top = 0; while (top < H - 1 && rowBlank(top)) top += 1;
  let bottom = H - 1; while (bottom > top && rowBlank(bottom)) bottom -= 1;
  let left = 0; while (left < W - 1 && colBlank(left)) left += 1;
  let right = W - 1; while (right > left && colBlank(right)) right -= 1;
  const cw = right - left + 1;
  const ch = bottom - top + 1;
  // Nothing to trim, or the "content" is tiny (a mostly white photo): keep the original.
  if ((left < 2 && top < 2 && W - 1 - right < 2 && H - 1 - bottom < 2) || cw < W * 0.3 || ch < H * 0.3) return null;
  // Square crop of the content, centred across, nearer the top (faces).
  const side = Math.min(cw, ch);
  const sx = left + (cw - side) / 2;
  const sy = top + (ch - side) * 0.25;
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const o = out.getContext('2d');
  if (!o) return null;
  o.drawImage(img, sx / scale, sy / scale, side / scale, side / scale, 0, 0, size, size);
  return out.toDataURL('image/jpeg', 0.9);
}

export function useTrimmedAvatar(url: string | null): string | null {
  const [src, setSrc] = useState<string | null>(url ? cache.get(url) || url : null);
  useEffect(() => {
    if (!url) { setSrc(null); return undefined; }
    if (cache.has(url)) { setSrc(cache.get(url)!); return undefined; }
    setSrc(url);
    let live = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let trimmed: string | null = null;
      try { trimmed = trimAvatar(img); } catch { trimmed = null; /* picture not readable (no CORS) */ }
      const final = trimmed || url;
      cache.set(url, final);
      if (live) setSrc(final);
    };
    img.src = url;
    return () => { live = false; };
  }, [url]);
  return src;
}
