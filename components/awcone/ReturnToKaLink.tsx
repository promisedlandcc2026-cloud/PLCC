import React, { useEffect, useState } from 'react';
import { Radio, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CHAT_ORIGIN } from '../../lib/awcOne';
import { useNav } from '../../lib/NavContext';

const STORAGE_KEY = 'plcc_return_to_ka_link';
const MAX_AGE = 3 * 60 * 60 * 1000;
const ROOM_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
type ReturnHint = { channelId: string; userId: string; expiresAt: number };

export function ReturnToKaLink() {
  const { isAuthenticated, userId } = useNav();
  const location = useLocation();
  const navigate = useNavigate();
  const [hint, setHint] = useState<ReturnHint | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !userId) {
      setHint(null);
      return;
    }
    const query = new URLSearchParams(location.search);
    const channelId = query.get('returnKaLink');
    if (channelId && ROOM_ID.test(channelId)) {
      const next = { channelId, userId: String(userId), expiresAt: Date.now() + MAX_AGE };
      setHint(next);
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* this page can still show the link */ }
      query.delete('returnKaLink');
      const search = query.toString();
      navigate({ pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash }, { replace: true, state: location.state });
      return;
    }
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      if (saved?.userId === String(userId) && ROOM_ID.test(saved.channelId) && saved.expiresAt > Date.now()) {
        setHint(saved);
      }
    } catch { /* storage may be unavailable */ }
  }, [isAuthenticated, userId, location, navigate]);

  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), Math.max(0, hint.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [hint]);

  if (!isAuthenticated || !hint || hint.userId !== String(userId)) return null;
  const href = `${CHAT_ORIGIN}/community/chat/${encodeURIComponent(hint.channelId)}?huddle=join&returnToCall=1`;

  return (
    <aside aria-label="Ka Link return" className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[100] mx-auto flex max-w-sm items-center gap-2 rounded-2xl border border-[#c9a35a] bg-[#152d23] p-2 text-white shadow-lg sm:inset-x-auto sm:right-4">
      <a href={href} className="flex min-h-11 flex-1 items-center gap-2 px-2 text-sm font-bold">
        <Radio size={18} className="text-[#ffe08a]" aria-hidden /> Return to Ka Link
      </a>
      <button type="button" aria-label="Dismiss Ka Link return link" className="grid h-11 w-11 place-items-center rounded-full"
        onClick={() => {
          setHint(null);
          try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* storage may be unavailable */ }
        }}>
        <X size={18} aria-hidden />
      </button>
    </aside>
  );
}
