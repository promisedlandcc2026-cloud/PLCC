import React, { useContext, useEffect, useRef } from 'react';
import { CallSessionContext } from '../../lib/callSession/CallSessionContext';
import type { VoiceHuddleProps } from './VoiceHuddle';

export default function CallLauncher(props: VoiceHuddleProps) {
  const open = useContext(CallSessionContext);
  const current = useRef(props);
  const openRef = useRef(open);
  const target = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  const { isOpen, channelId } = props;

  useEffect(() => {
    current.current = props;
    openRef.current = open;
  });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!isOpen || !channelId) return;
    const session = current.current;
    openRef.current?.({
      ...session,
      embedTarget: target.current,
      onClose: () => {
        if (mounted.current && current.current.channelId === channelId) current.current.onClose();
      },
      onPresenceChange: (presence) => {
        if (mounted.current) current.current.onPresenceChange?.(presence);
      },
    });
  }, [isOpen, channelId]);

  return props.embedded ? <div ref={target} className="h-full w-full" /> : null;
}
