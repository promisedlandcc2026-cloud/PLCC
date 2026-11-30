import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';

export function KaLinkWorkspaceSignIn() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const attempt = useRef<Promise<void> | null>(null);
  useEffect(() => {
    if (!attempt.current) {
      const query = new URLSearchParams(search);
      const token = query.get('token');
      // The token is single-use and stays in the fragment. Remove it before verifying.
      window.history.replaceState(window.history.state, '', '#/ka-link-workspace-auth');
      attempt.current = (async () => {
        if (token && supabase) {
          const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: 'magiclink' });
          if (!error) return;
        }
      })().catch(() => undefined);
    }
    let active = true;
    void attempt.current.then(() => { if (active) navigate('/launcher', { replace: true }); });
    return () => { active = false; };
  }, [navigate, search]);

  return <main role="status" className="p-6 text-sm">Opening PLCC ONE…</main>;
}
