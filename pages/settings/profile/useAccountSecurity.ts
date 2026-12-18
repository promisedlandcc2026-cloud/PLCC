import { useCallback, useEffect, useState } from 'react';
import {
  listPasskeys,
  registerPasskey,
  deletePasskey,
  listMfaFactors,
  startMfaEnroll,
  confirmMfaEnroll,
  removeMfaFactor,
  needsMfaStepUp,
  isMfaStepUpError,
  verifyMfaStepUp,
  clearUnfinishedMfa,
  type PasskeyInfo,
  type MfaFactor,
  type MfaEnrollStart,
} from '../../../lib/authSecurity';
import { errorMessage } from './ui';

export type SecurityPanel = 'mfa' | 'passkey';

/** An action waiting for the authenticator code before Supabase will allow it. */
type PendingAction = { label: string; task: () => Promise<void>; fallback: string };

/** Passkeys + authenticator-app (TOTP) state for the signed-in user. */
export function useAccountSecurity(userId: string | null | undefined) {
  const [panel, setPanel] = useState<SecurityPanel | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([]);
  const [mfaFactors, setMfaFactors] = useState<MfaFactor[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mfaEnroll, setMfaEnroll] = useState<MfaEnrollStart | null>(null);
  const [stepUp, setStepUp] = useState<PendingAction | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    Promise.all([listPasskeys(), listMfaFactors()])
      .then(([keys, factors]) => {
        if (cancelled) return;
        setPasskeys(keys);
        setMfaFactors(factors);
      })
      .catch((err) => console.warn('[Security] status load failed', err));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const run = async (fallback: string, task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Runs a passkey / 2-step change. If 2-step is on and this session hasn't entered the
   * authenticator code yet, asks for it first (Supabase requires it), then runs the change.
   */
  const runProtected = async (label: string, fallback: string, task: () => Promise<void>) => {
    setError(null);
    let ask = false;
    try {
      ask = await needsMfaStepUp();
    } catch {
      ask = false;
    }
    if (ask) {
      setStepUp({ label, task, fallback });
      return;
    }
    setBusy(true);
    try {
      await task();
    } catch (err) {
      if (!isMfaStepUpError(err)) {
        setError(errorMessage(err, fallback));
      } else {
        // No finished authenticator app? Then an unfinished 2-step setup is blocking it:
        // clear it and try once more instead of asking for a code the member doesn't have.
        let hasVerified = true;
        try {
          hasVerified = await clearUnfinishedMfa();
        } catch {
          hasVerified = true;
        }
        if (hasVerified) {
          setStepUp({ label, task, fallback });
        } else {
          try {
            await task();
            setMfaFactors(await listMfaFactors());
          } catch (retryErr) {
            setError(errorMessage(retryErr, fallback));
          }
        }
      }
    } finally {
      setBusy(false);
    }
  };

  /** Returns true when the code worked and the waiting change went through. */
  const confirmStepUp = async (code: string): Promise<boolean> => {
    if (!stepUp || code.trim().length < 6) return false;
    const pending = stepUp;
    let ok = false;
    setBusy(true);
    setError(null);
    try {
      await verifyMfaStepUp(code);
    } catch (err) {
      setError(errorMessage(err, 'That code did not work'));
      setBusy(false);
      return false;
    }
    setStepUp(null);
    try {
      await pending.task();
      ok = true;
    } catch (err) {
      setError(errorMessage(err, pending.fallback));
    } finally {
      setBusy(false);
    }
    return ok;
  };

  const cancelStepUp = () => {
    setStepUp(null);
    setError(null);
  };

  const openPanel = async (next: SecurityPanel) => {
    setPanel(next);
    setError(null);
    setStepUp(null);
    setMfaEnroll(null);
    setLoading(true);
    try {
      if (next === 'passkey') setPasskeys(await listPasskeys());
      else setMfaFactors(await listMfaFactors());
    } catch (err) {
      setError(errorMessage(err, 'Could not load security settings'));
    } finally {
      setLoading(false);
    }
  };

  const closePanel = useCallback(() => {
    setPanel((current) => (busy ? current : null));
  }, [busy]);

  const addPasskey = () =>
    runProtected('add a passkey', 'Could not add passkey. Check Supabase Passkeys settings (site address must match).', async () => {
      const label =
        typeof window !== 'undefined'
          ? `${window.navigator.platform || 'Device'} · ${new Date().toLocaleDateString()}`
          : 'My device';
      await registerPasskey(label);
      setPasskeys(await listPasskeys());
    });

  const removePasskey = async (id: string) => {
    if (!confirm('Remove this passkey from your account?')) return;
    await runProtected('remove this passkey', 'Could not remove passkey', async () => {
      await deletePasskey(id);
      setPasskeys(await listPasskeys());
    });
  };

  const startMfa = () =>
    run('Could not start 2-step setup', async () => {
      setMfaEnroll(await startMfaEnroll('PLCC-Canaan'));
    });

  /** Returns true when the factor was verified and turned on. */
  const confirmMfa = async (code: string): Promise<boolean> => {
    if (!mfaEnroll || code.trim().length < 6) return false;
    let ok = false;
    await run('That code did not work', async () => {
      await confirmMfaEnroll(mfaEnroll.factorId, code);
      setMfaEnroll(null);
      setMfaFactors(await listMfaFactors());
      ok = true;
    });
    return ok;
  };

  const removeMfa = async (id: string) => {
    if (!confirm('Turn off 2-step authentication for this app?')) return;
    await runProtected('turn off 2-step', 'Could not turn off 2-step', async () => {
      await removeMfaFactor(id);
      setMfaFactors(await listMfaFactors());
    });
  };

  return {
    panel,
    openPanel,
    closePanel,
    passkeys,
    mfaFactors,
    loading,
    busy,
    error,
    setError,
    mfaEnroll,
    addPasskey,
    removePasskey,
    startMfa,
    confirmMfa,
    removeMfa,
    stepUp,
    confirmStepUp,
    cancelStepUp,
  };
}

export type AccountSecurity = ReturnType<typeof useAccountSecurity>;
