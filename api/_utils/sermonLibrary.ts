/**
 * Sermon Library (Dec 2026). SQL: supabase/sermon_library.sql.
 *
 * - Every 6 hours (/api/warm?task=sermon-import) new uploads on the PLCC YouTube channel
 *   (@plccgracelove) are copied into sermons. Shorts and how-to/tutorial videos are skipped.
 *   If a sermon was already entered for that date without a video, the video is attached to it
 *   (so the Sunday sermon notes stay the one sermon for that day).
 * - Sermon Manager can set a YouTube link, a Luganda summary, or hide a sermon.
 * - Saving still works before sermon_library.sql is run (new columns are dropped and retried).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { SERMON_LIBRARY_COLUMNS } from './routeAccess.js';

/** PLCC GRACELOVE (youtube.com/@plccgracelove). Override with SERMON_YOUTUBE_CHANNEL_ID. */
export const PLCC_YOUTUBE_CHANNEL_ID = 'UCecsx4U61ap-pbkLV42hcUA';
const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const SKIP_TITLE_RE = /\b(how to|tutorial|#shorts?|shorts)\b/i;
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** A YouTube link or bare id → the 11-character video id, or null. */
export function youtubeIdFromUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (ID_RE.test(s)) return s;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') || u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1] || null;
    }
    return id && ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function thumbnailFor(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

/** Clean Sermon Manager input for the library fields. */
export function prepareSermonRow(row: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = { ...row };
  if ('youtube_video_id' in out) {
    const raw = String(out.youtube_video_id ?? '').trim();
    if (!raw) {
      out.youtube_video_id = null;
      out.thumbnail_url = null;
    } else {
      const id = youtubeIdFromUrl(raw);
      if (!id) return { error: 'That YouTube link was not recognised. Paste the full video link.' };
      out.youtube_video_id = id;
      out.thumbnail_url = thumbnailFor(id);
    }
  }
  if ('summary_lg' in out) {
    const t = String(out.summary_lg ?? '').trim();
    out.summary_lg = t ? t.slice(0, 5000) : null;
  }
  if ('hidden' in out) out.hidden = Boolean(out.hidden);
  return out;
}

function missingLibraryColumn(err: any): boolean {
  const m = String(err?.message || '');
  return /column|schema cache/i.test(m) && SERMON_LIBRARY_COLUMNS.some((c) => m.includes(c));
}

/** Insert/update a sermon; if the library SQL isn't run yet, retry without the new columns. */
export async function saveSermonRow(
  supabase: SupabaseClient,
  row: Record<string, any>,
  op: (q: any, r: Record<string, any>) => any
): Promise<{ data: any; error: any }> {
  const first = await op(supabase.from('sermons'), row).select().single();
  if (!first.error || !missingLibraryColumn(first.error)) return first;
  const legacy = { ...row };
  for (const c of SERMON_LIBRARY_COLUMNS) delete legacy[c];
  return op(supabase.from('sermons'), legacy).select().single();
}

export type FeedVideo = { videoId: string; title: string; published: string; isShort: boolean };

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

/** Parse the channel's public RSS feed (newest first). */
export function parseYoutubeFeed(xml: string): FeedVideo[] {
  const out: FeedVideo[] = [];
  for (const entry of String(xml || '').split('<entry>').slice(1)) {
    const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim() || '';
    const title = decode(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '');
    const published = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || '';
    const link = entry.match(/<link[^>]*href="([^"]+)"/)?.[1] || '';
    if (!ID_RE.test(videoId) || !title || !published) continue;
    out.push({ videoId, title: title.slice(0, 200), published, isShort: /\/shorts\//.test(link) });
  }
  return out;
}

/** Sermons only: no Shorts, no how-to/tutorial videos (e.g. PLCC ONE help videos). */
export function isSermonVideo(v: FeedVideo): boolean {
  return !v.isShort && !SKIP_TITLE_RE.test(v.title);
}

/** The Kampala calendar date a video was published on (YYYY-MM-DD). */
export function eatDate(iso: string): string {
  return new Date(new Date(iso).getTime() + EAT_OFFSET_MS).toISOString().slice(0, 10);
}

/** Cron: copy new sermon videos into sermons. Never throws. */
export async function runSermonImport(
  supabase: SupabaseClient,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; added: number; attached: number; skipped: number; error?: string }> {
  const channel = String(process.env.SERMON_YOUTUBE_CHANNEL_ID || PLCC_YOUTUBE_CHANNEL_ID).trim();
  let xml = '';
  try {
    const res = await fetchImpl(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel)}`, {
      headers: { Accept: 'application/atom+xml, application/xml' },
    });
    if (!res.ok) return { ok: false, added: 0, attached: 0, skipped: 0, error: `feed ${res.status}` };
    xml = await res.text();
  } catch (err: any) {
    return { ok: false, added: 0, attached: 0, skipped: 0, error: 'feed unreachable' };
  }

  const videos = parseYoutubeFeed(xml).slice(0, 15);
  const sermons = videos.filter(isSermonVideo);
  let skipped = videos.length - sermons.length;
  if (!sermons.length) return { ok: true, added: 0, attached: 0, skipped };

  const { data: known, error } = await supabase
    .from('sermons')
    .select('youtube_video_id')
    .in('youtube_video_id', sermons.map((v) => v.videoId));
  if (error) {
    console.error('[SermonImport] lookup failed:', error.message);
    return { ok: false, added: 0, attached: 0, skipped, error: missingLibraryColumn(error) ? 'run sermon_library.sql' : 'lookup failed' };
  }
  const have = new Set((known || []).map((r: any) => r.youtube_video_id));

  let added = 0;
  let attached = 0;
  // Oldest first, so two videos on one day attach/insert in upload order.
  for (const v of sermons.reverse()) {
    if (have.has(v.videoId)) {
      skipped += 1;
      continue;
    }
    const date = eatDate(v.published);
    const { data: sameDay } = await supabase
      .from('sermons')
      .select('id')
      .eq('date', date)
      .is('youtube_video_id', null)
      .order('created_at', { ascending: true })
      .limit(1);
    if (sameDay?.length) {
      const upd = await supabase
        .from('sermons')
        .update({ youtube_video_id: v.videoId, thumbnail_url: thumbnailFor(v.videoId) })
        .eq('id', sameDay[0].id)
        .is('youtube_video_id', null);
      if (!upd.error) attached += 1;
      continue;
    }
    const ins = await supabase.from('sermons').insert([
      {
        title: v.title,
        date,
        speaker: null,
        youtube_video_id: v.videoId,
        thumbnail_url: thumbnailFor(v.videoId),
        source: 'youtube',
      },
    ]);
    if (ins.error) {
      if (!/duplicate key/i.test(ins.error.message)) console.error('[SermonImport] insert failed:', ins.error.message);
      continue;
    }
    added += 1;
  }
  return { ok: true, added, attached, skipped };
}
