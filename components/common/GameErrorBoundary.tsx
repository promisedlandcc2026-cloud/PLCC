import React from 'react';
import { reloadForNewBuild } from '../../lib/lazyWithReload';

/** If a game page fails to open, say so with a Reload button instead of failing silently. */
export default class GameErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[games] page failed to open', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-[#16251f]">
        <h1 className="font-fraunces text-2xl font-semibold">The game couldn’t open</h1>
        <p className="mt-2 text-sm text-[#5b665f]">This usually means the app updated while it was open. Reloading fixes it.</p>
        <button
          type="button"
          onClick={() => { if (!reloadForNewBuild()) window.location.reload(); }}
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-2xl bg-[#1d372c] px-6 font-semibold text-white"
        >
          Reload
        </button>
        <p className="mt-4 break-words text-[11px] text-[#9aa29c]">{String(this.state.error?.message || '').slice(0, 160)}</p>
      </div>
    );
  }
}
