import { assert } from '~/helpers';
import type { SafeWalletRequest } from '~/preload';
import type { UtxoFormValues } from './UtxoForm';

// A Safe never falls back to the standard flow: options the Safe path cannot
// honour are errors.
export async function toUtxoSafeRequest(
  coin: string,
  values: UtxoFormValues
): Promise<SafeWalletRequest | undefined> {
  const keycard = {
    boxA: values.userKey.trim(),
    boxB: values.backupKey.trim(),
    boxC: values.bitgoKey.trim(),
  };
  // isSafeKeycard is true when any box it is given is a Safe box, so ask per box.
  const isSafe = await Promise.all(
    Object.values(keycard).map(box =>
      window.queries.isSafeKeycard({ boxA: box, boxB: box, boxC: box })
    )
  );
  if (!isSafe.some(Boolean)) return undefined;
  assert(
    isSafe.every(Boolean),
    'Box A, B and C must all be from the same Safe keycard.'
  );

  assert(
    values.recoverySource === 'blockchain',
    'Safe keycards cannot be used with a PSBT. Choose "Scan Blockchain".'
  );
  assert(
    !values.krsProvider,
    'Key Recovery Services are not supported for Safe wallets.'
  );

  return {
    derivationCoin: coin,
    recoverCoin: coin,
    mode: 'signed',
    baseParams: {
      apiKey: values.apiKey,
      recoveryDestination: values.recoveryDestination,
      scan: Number(values.scan),
      feeRate: values.feeRate ? Number(values.feeRate) : undefined,
      ignoreAddressTypes: [],
    },
    keycard,
    password: values.walletPassphrase,
  };
}
