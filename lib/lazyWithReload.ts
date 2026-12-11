/**
 * After a new deploy, an app that was already open still points at the old build's
 * file names, so loading a page that hasn't been opened yet (the games) fails and
 * the tap seems to do nothing. When that happens we reload once to pick up the new
 * build. A short timestamp in sessionStorage stops a reload loop if the file really is broken.
 */
import React from 'react';

const KEY = 'plcc_chunk_reload_at';

function isChunkError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  return /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|error loading dynamically|Failed to fetch/i.test(msg);
}

/** Reload once (per 30 s) to fetch the latest build. Returns false if we already just tried. */
export function reloadForNewBuild(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* storage blocked: still reload once */
  }
  window.location.reload();
  return true;
}

export function lazyWithReload<T extends React.ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return React.lazy(() =>
    load().catch((err) => {
      if (isChunkError(err) && reloadForNewBuild()) {
        // Keep the current screen while the page reloads.
        return new Promise<{ default: T }>(() => {});
      }
      throw err;
    }),
  );
}

/** Vite fires this when a preloaded file from an old build is missing. */
export function installNewBuildReload() {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewBuild()) event.preventDefault();
  });
}
