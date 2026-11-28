import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toUtxoSafeRequest } from './safeHandoff';
import type { UtxoFormValues } from './UtxoForm';

const values: UtxoFormValues = {
  recoverySource: 'blockchain',
  krsProvider: '',
  userKey: ' box-a ',
  backupKey: 'box-b\n',
  bitgoKey: ' box-c',
  walletPassphrase: 'safe-password',
  feeRate: null,
  blockHeight: null,
  apiKey: 'api-key',
  recoveryDestination: 'destination',
  scan: 20,
  psbt: '',
};

const isSafeKeycard = vi.fn();

describe('toUtxoSafeRequest', () => {
  beforeEach(() => {
    isSafeKeycard.mockReset();
    window.queries = { isSafeKeycard } as unknown as typeof window.queries;
  });

  it('returns undefined for a normal keycard', async () => {
    isSafeKeycard.mockResolvedValue(false);

    await expect(toUtxoSafeRequest('btc', values)).resolves.toBeUndefined();
  });

  it('asks the main process about each trimmed box', async () => {
    isSafeKeycard.mockResolvedValue(false);

    await toUtxoSafeRequest('btc', values);

    for (const [index, box] of ['box-a', 'box-b', 'box-c'].entries()) {
      expect(isSafeKeycard).toHaveBeenNthCalledWith(index + 1, {
        boxA: box,
        boxB: box,
        boxC: box,
      });
    }
  });

  it('rejects a keycard that mixes a Safe box with a normal box', async () => {
    isSafeKeycard.mockImplementation(({ boxA }: { boxA: string }) =>
      Promise.resolve(boxA === 'box-a')
    );

    await expect(toUtxoSafeRequest('btc', values)).rejects.toThrow(
      'must all be from the same Safe keycard'
    );
  });

  it('builds a signed scan request for a Safe keycard', async () => {
    isSafeKeycard.mockResolvedValue(true);

    await expect(
      toUtxoSafeRequest('btc', { ...values, feeRate: 12 })
    ).resolves.toEqual({
      derivationCoin: 'btc',
      recoverCoin: 'btc',
      mode: 'signed',
      baseParams: {
        apiKey: 'api-key',
        recoveryDestination: 'destination',
        scan: 20,
        feeRate: 12,
        ignoreAddressTypes: [],
      },
      keycard: { boxA: 'box-a', boxB: 'box-b', boxC: 'box-c' },
      password: 'safe-password',
    });
  });

  it('rejects a Safe keycard with a PSBT instead of using the standard flow', async () => {
    isSafeKeycard.mockResolvedValue(true);

    await expect(
      toUtxoSafeRequest('btc', { ...values, recoverySource: 'psbt' })
    ).rejects.toThrow('Safe keycards cannot be used with a PSBT');
  });

  it('rejects a Safe keycard with a Key Recovery Service', async () => {
    isSafeKeycard.mockResolvedValue(true);

    await expect(
      toUtxoSafeRequest('btc', { ...values, krsProvider: 'dai' })
    ).rejects.toThrow('Key Recovery Services are not supported');
  });

  it('does not reject a normal keycard that uses a PSBT or KRS', async () => {
    isSafeKeycard.mockResolvedValue(false);

    await expect(
      toUtxoSafeRequest('btc', {
        ...values,
        recoverySource: 'psbt',
        krsProvider: 'dai',
      })
    ).resolves.toBeUndefined();
  });
});
