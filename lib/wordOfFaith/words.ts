/**
 * Word of Faith — accepted guesses for each word length (5, 6, 7).
 * Each list is its own chunk and only downloads when that level is opened (mobile data).
 * Call loadWords(n) before checking guesses; the server awaits it too.
 */
const cache = new Map<number, Set<string>>();

export async function loadWords(length: number): Promise<Set<string>> {
  const hit = cache.get(length);
  if (hit) return hit;
  let raw: string;
  if (length === 6) raw = (await import('./words6')).default;
  else if (length === 7) raw = (await import('./words7')).default;
  else raw = (await import('./words5')).default;
  const set = new Set(raw.split(' '));
  cache.set(length, set);
  return set;
}

/** The list if it has loaded, otherwise null. */
export function allowedWords(length: number): Set<string> | null {
  return cache.get(length) || null;
}
