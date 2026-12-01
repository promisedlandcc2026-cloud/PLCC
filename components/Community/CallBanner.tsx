import React, { useRef, useState } from 'react';
import { Maximize2, Mic, MicOff, PhoneOff, Radio } from 'lucide-react';

type Props = {
  name: string;
  connected: boolean;
  muted: boolean;
  participantCount: number;
  status: string;
  error: string | null;
  onToggleMute: () => Promise<void>;
  onExpand: () => void;
  onLeave: () => Promise<void>;
};

const buttonClass = 'grid h-11 w-11 shrink-0 place-items-center rounded-xl focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-40';

export default function CallBanner({
  name, connected, muted, participantCount, status, error, onToggleMute, onExpand, onLeave,
}: Props) {
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function runAction(action: () => Promise<void>, failureMessage: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch {
      setActionError(failureMessage);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <aside aria-label="Active call controls" data-call-banner="true" className="pointer-events-none fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[180] sm:inset-x-auto sm:right-4">
      <div className="pointer-events-auto mx-auto max-w-lg rounded-2xl border border-gold/30 bg-[#0d1a14]/95 px-3 py-2.5 text-white shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${connected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/60'}`}>
            <Radio size={16} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-gold">{name || 'Ka Link'}</p>
            <p className="truncate text-xs text-white/75">
              {connected && participantCount > 0
                ? `${participantCount} on call · mic ${muted ? 'off' : 'on'}`
                : status}
            </p>
          </div>
          <button type="button" disabled={busy || !connected} onClick={() => void runAction(onToggleMute, 'Could not change the microphone.')} aria-label={muted ? 'Unmute microphone' : 'Mute microphone'} data-call-banner-mute="true" className={`${buttonClass} ${muted ? 'bg-red-700 hover:bg-red-800' : 'bg-white/15 hover:bg-white/25'}`}>
            {muted ? <MicOff size={18} aria-hidden /> : <Mic size={18} aria-hidden />}
          </button>
          <button type="button" disabled={busy} onClick={onExpand} aria-label="Expand call" data-call-banner-expand="true" className={`${buttonClass} bg-gold text-burgundy hover:bg-gold/90`}>
            <Maximize2 size={18} aria-hidden />
          </button>
          <button type="button" disabled={busy} onClick={() => void runAction(onLeave, 'Could not leave the call.')} aria-label="Leave call" data-call-banner-leave="true" className={`${buttonClass} bg-burgundy text-gold hover:bg-white/10`}>
            <PhoneOff size={18} aria-hidden />
          </button>
        </div>
        {(actionError || error) && <p role="status" className="mt-1 text-sm text-red-200">{actionError || error}</p>}
      </div>
    </aside>
  );
}
