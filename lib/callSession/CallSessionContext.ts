import { createContext } from 'react';
import type { VoiceHuddleProps } from '../../components/Community/VoiceHuddle';

export type CallSession = Omit<VoiceHuddleProps, 'isOpen' | 'minimized' | 'onMinimize' | 'onExpand'>;

export const CallSessionContext = createContext<((session: CallSession) => void) | null>(null);
