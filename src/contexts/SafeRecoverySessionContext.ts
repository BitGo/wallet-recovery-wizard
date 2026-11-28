import * as React from 'react';
import type { SafeWalletRequest } from '~/preload';

// Memory only: the keycard and password never go in router state or storage.
type SafeRecoverySessionContextValue = [
  SafeWalletRequest | undefined,
  React.Dispatch<React.SetStateAction<SafeWalletRequest | undefined>>,
];

export const SafeRecoverySessionContext = React.createContext<
  SafeRecoverySessionContextValue | undefined
>(undefined);

export const useSafeRecoverySession = () => {
  const session = React.useContext(SafeRecoverySessionContext);

  if (session === undefined) {
    throw new Error(
      'useSafeRecoverySession must be used within a SafeRecoverySessionContext provider'
    );
  }

  return session;
};
