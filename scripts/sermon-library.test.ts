/**
 * Sermon Library (Dec 2026): YouTube import + Sermon Manager fields.
 * Run: npm run test:sermon-library
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eatDate, isSermonVideo, parseYoutubeFeed, prepareSermonRow, runSermonImport, youtubeIdFromUrl } from '../api/_utils/sermonLibrary.ts';

const FEED = `<?xml version="1.0"?><feed>
<entry><yt:videoId>AAAAAAAAAAA</yt:videoId><title>Sunday Service &amp; Word | Pastor Grace</title>
<link rel="alternate" href="https://www.youtube.com/watch?v=AAAAAAAAAAA"/><published>2026-12-13T21:30:00+00:00</published></entry>
<entry><yt:videoId>BBBBBBBBBBB</yt:videoId><title>Faith clip</title>
<link rel="alternate" href="https://www.youtube.com/shorts/BBBBBBBBBBB"/><published>2026-12-12T08:00:00+00:00</published></entry>
<entry><yt:videoId>CCCCCCCCCCC</yt:videoId><title>How to create a PLCC ONE account</title>
<link rel="alternate" href="https://www.youtube.com/watch?v=CCCCCCCCCCC"/><published>2026-12-09T08:00:00+00:00</published></entry>
</feed>`;

describe('YouTube links', () => {
  it('reads every common link shape', () => {
    assert.equal(youtubeIdFromUrl('https://youtu.be/AAAAAAAAAAA'), 'AAAAAAAAAAA');
    assert.equal(youtubeIdFromUrl('https://www.youtube.com/watch?v=AAAAAAAAAAA&t=30'), 'AAAAAAAAAAA');
    assert.equal(youtubeIdFromUrl('https://m.youtube.com/live/AAAAAAAAAAA?si=x'), 'AAAAAAAAAAA');
    assert.equal(youtubeIdFromUrl('AAAAAAAAAAA'), 'AAAAAAAAAAA');
    assert.equal(youtubeIdFromUrl('https://evil.example/watch?v=AAAAAAAAAAA'), null);
  });
  it('Sermon Manager rejects a bad link and clears an empty one', () => {
    assert.ok('error' in prepareSermonRow({ youtube_video_id: 'not a link' }));
    assert.deepEqual(prepareSermonRow({ youtube_video_id: '' }), { youtube_video_id: null, thumbnail_url: null });
    assert.equal(prepareSermonRow({ youtube_video_id: 'https://youtu.be/AAAAAAAAAAA' }).thumbnail_url, 'https://i.ytimg.com/vi/AAAAAAAAAAA/mqdefault.jpg');
  });
});

describe('feed', () => {
  const videos = parseYoutubeFeed(FEED);
  it('parses titles (decoded), dates and Shorts', () => {
    assert.equal(videos.length, 3);
    assert.equal(videos[0].title, 'Sunday Service & Word | Pastor Grace');
    assert.equal(videos[1].isShort, true);
  });
  it('imports sermons only (no Shorts, no how-to videos)', () => {
    assert.deepEqual(videos.filter(isSermonVideo).map((v) => v.videoId), ['AAAAAAAAAAA']);
  });
  it('dates use Kampala time', () => {
    assert.equal(eatDate('2026-12-13T21:30:00+00:00'), '2026-12-14');
  });
});

describe('import', () => {
  function fakeDb(existingSameDay: boolean) {
    const calls: any[] = [];
    const chain = (table: string, result: any) => {
      const q: any = {
        select: () => q, in: () => q, eq: () => q, is: () => q, order: () => q,
        limit: () => Promise.resolve(result.limit ?? { data: [] }),
        insert: (rows: any) => (calls.push(['insert', rows[0]]), Promise.resolve({ error: null })),
        update: (row: any) => (calls.push(['update', row]), { eq: () => ({ is: () => Promise.resolve({ error: null }) }) }),
        then: (r: any) => Promise.resolve(result.in ?? { data: [], error: null }).then(r),
      };
      return q;
    };
    const db: any = { from: (t: string) => chain(t, { in: { data: [], error: null }, limit: { data: existingSameDay ? [{ id: 's1' }] : [] } }) };
    return { db, calls };
  }
  const fetchFeed: any = async () => ({ ok: true, text: async () => FEED });

  it('adds a new sermon from YouTube', async () => {
    const { db, calls } = fakeDb(false);
    const r = await runSermonImport(db, fetchFeed);
    assert.equal(r.added, 1);
    assert.equal(r.skipped, 2);
    assert.equal(calls[0][1].source, 'youtube');
    assert.equal(calls[0][1].date, '2026-12-14');
  });
  it("attaches the video to that day's sermon instead of making a second one", async () => {
    const { db, calls } = fakeDb(true);
    const r = await runSermonImport(db, fetchFeed);
    assert.equal(r.attached, 1);
    assert.equal(r.added, 0);
    assert.equal(calls[0][0], 'update');
  });
});

describe('wiring', () => {
  it('runs every 6 hours and keeps old saves working', () => {
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
    assert.ok(vercel.crons.some((c: any) => c.path === '/api/warm?task=sermon-import'));
    assert.match(readFileSync('api/_utils/core.ts', 'utf8'), /saveSermonRow\(supabaseAdmin, row/);
  });
});
