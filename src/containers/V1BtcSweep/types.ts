import type { BitGoV1Unspent } from '@bitgo/abstract-utxo';

/**
 * A v1 wallet unspent as returned by `GET /api/v1/wallet/{id}/unspents`.
 *
 * The sweep builder and signer need `redeemScript`; the SDK type only declares
 * the three fields required to identify the output, so extend it here.
 */
export type V1Unspent = BitGoV1Unspent & {
  redeemScript: string;
  address?: string;
  script?: string;
  chainPath?: string;
  isChange?: boolean;
  confirmations?: number;
  instant?: boolean;
  [key: string]: unknown;
};
