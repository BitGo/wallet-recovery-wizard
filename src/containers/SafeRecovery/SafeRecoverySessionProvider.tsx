import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SafeRecoverySessionContext } from '~/contexts';
import type { SafeWalletRequest } from '~/preload';

// Only the discovery route may hold the keycard and password: leaving it for
// any other route (back, success, or a new coin) drops them.
export function SafeRecoverySessionProvider() {
  const session = useState<SafeWalletRequest | undefined>();
  const [, setSession] = session;
  const { pathname } = useLocation();

  useEffect(() => {
    if (!pathname.endsWith('/safe')) setSession(undefined);
  }, [pathname, setSession]);

  return (
    <SafeRecoverySessionContext.Provider value={session}>
      <Outlet />
    </SafeRecoverySessionContext.Provider>
  );
}
