import { useCallback, useEffect, useRef, useState } from 'react';
import { ipcErrorMessage } from '~/helpers';
import type {
  SafeDiscoveryRow,
  SafeRecoveryProgress,
  SafeWalletRequest,
} from '~/preload';

export type DiscoveryPhase = 'scanning' | 'done' | 'stopped' | 'failed';

// A scan that the effect cleanup abandoned must not start: React StrictMode
// mounts twice in development, and the main process runs one scan at a time.
type Run = { cancelled: boolean };

// Progress also carries sweep statuses, which discovery never emits.
export function toDiscoveryRow(
  progress: SafeRecoveryProgress
): SafeDiscoveryRow | undefined {
  const { slot, account, status } = progress;
  if (status !== 'funded' && status !== 'empty' && status !== 'error') {
    return undefined;
  }
  return {
    slot,
    account,
    status,
    ...('error' in progress && progress.error ? { error: progress.error } : {}),
  };
}

export function useSafeDiscovery(session: SafeWalletRequest) {
  const [rows, setRows] = useState<ReadonlyMap<string, SafeDiscoveryRow>>(
    new Map()
  );
  const [phase, setPhase] = useState<DiscoveryPhase>('scanning');
  const [error, setError] = useState<string>();
  const stopRequested = useRef(false);
  const lastRun = useRef<Promise<void>>(Promise.resolve());

  const upsert = useCallback((incoming: readonly SafeDiscoveryRow[]) => {
    setRows(previous => {
      const next = new Map(previous);
      for (const row of incoming) next.set(`${row.slot}/${row.account}`, row);
      return next;
    });
  }, []);

  const scan = useCallback(
    async (run: Run) => {
      if (run.cancelled) return;
      stopRequested.current = false;
      setPhase('scanning');
      setError(undefined);
      const unsubscribe = window.events.onSafeRecoveryProgress(progress => {
        const row = toDiscoveryRow(progress);
        if (row) upsert([row]);
      });
      try {
        upsert(
          await window.commands.discoverSafeWallets({
            ...session,
            startAccount: 0,
          })
        );
        setPhase(stopRequested.current ? 'stopped' : 'done');
      } catch (err) {
        setError(ipcErrorMessage(err));
        setPhase('failed');
      } finally {
        unsubscribe();
      }
    },
    [session, upsert]
  );

  const start = useCallback(
    (run: Run) => {
      lastRun.current = lastRun.current.then(() => scan(run));
    },
    [scan]
  );

  useEffect(() => {
    const run: Run = { cancelled: false };
    start(run);
    return () => {
      run.cancelled = true;
      void window.commands.cancelSafeRecovery();
    };
  }, [start]);

  const stop = useCallback(() => {
    stopRequested.current = true;
    void window.commands.cancelSafeRecovery();
  }, []);

  const retry = useCallback(() => start({ cancelled: false }), [start]);

  return { rows: [...rows.values()], phase, error, stop, retry };
}
