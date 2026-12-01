import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import VoiceHuddle from './VoiceHuddle';
import { CallSessionContext, type CallSession } from '../../lib/callSession/CallSessionContext';

export default function GlobalCallHost({ children }: React.PropsWithChildren) {
  const { pathname } = useLocation();
  const [session, setSession] = useState<CallSession | null>(null);
  const [visibleOnPath, setVisibleOnPath] = useState<string | null>(null);

  useEffect(() => {
    setVisibleOnPath((path) => path === pathname ? path : null);
  }, [pathname]);

  const open = useCallback((next: CallSession) => {
    // A request for another room must never disconnect a call that is already open.
    if (session && session.channelId !== next.channelId) {
      next.onClose();
    } else {
      setSession(next);
    }
    setVisibleOnPath(pathname);
  }, [pathname, session]);

  return (
    <CallSessionContext.Provider value={open}>
      {children}
      {session && (
        <VoiceHuddle
          {...session}
          key={session.channelId}
          isOpen
          minimized={visibleOnPath !== pathname}
          onMinimize={() => setVisibleOnPath(null)}
          onExpand={() => setVisibleOnPath(pathname)}
          onClose={() => {
            setSession(null);
            session.onClose();
          }}
        />
      )}
    </CallSessionContext.Provider>
  );
}
