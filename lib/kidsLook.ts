import { useEffect } from 'react';

/* Shared look for the kids' pages (Kids View, My Bible). */

export const FONT = "'Fredoka', 'Manrope', ui-rounded, system-ui, sans-serif";
export const CLAY =
  '0 14px 28px rgba(40,40,80,.12), 0 2px 4px rgba(40,40,80,.06), inset 0 2px 0 rgba(255,255,255,.75), inset 0 -5px 0 rgba(40,40,80,.05)';
export const BTN =
  '0 6px 12px rgba(30,30,70,.22), inset 0 2px 0 rgba(255,255,255,.35), inset 0 -4px 0 rgba(0,0,0,.14)';

/* KJV (public domain) — rotates by week of the year. */
export const VERSES: Array<{ text: string; ref: string }> = [
  { text: 'This is the day which the Lord hath made; we will rejoice and be glad in it.', ref: 'Psalm 118:24' },
  { text: 'Be strong and of a good courage… for the Lord thy God is with thee whithersoever thou goest.', ref: 'Joshua 1:9' },
  { text: 'I can do all things through Christ which strengtheneth me.', ref: 'Philippians 4:13' },
  { text: 'Thy word is a lamp unto my feet, and a light unto my path.', ref: 'Psalm 119:105' },
  { text: 'Children, obey your parents in the Lord: for this is right.', ref: 'Ephesians 6:1' },
  { text: 'The Lord is my shepherd; I shall not want.', ref: 'Psalm 23:1' },
  { text: 'Be ye kind one to another, tenderhearted, forgiving one another.', ref: 'Ephesians 4:32' },
  { text: 'What time I am afraid, I will trust in thee.', ref: 'Psalm 56:3' },
];

export function verseOfTheWeek() {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), 0, 1);
  const week = Math.floor((now.getTime() - start) / (7 * 86_400_000));
  return VERSES[week % VERSES.length];
}

export function useKidsFont() {
  useEffect(() => {
    const id = 'kids-view-font';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap';
    document.head.appendChild(link);
  }, []);
}
