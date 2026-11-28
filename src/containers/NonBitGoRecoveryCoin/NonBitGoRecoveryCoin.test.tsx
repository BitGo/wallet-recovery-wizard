import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FormikHelpers } from 'formik';
import type { Dispatch, SetStateAction } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertBannerContext, SafeRecoverySessionContext } from '~/contexts';
import { NonBitGoRecoveryCoin } from './NonBitGoRecoveryCoin';
import type { UtxoFormProps, UtxoFormValues } from './UtxoForm';
import type { SolanaFormProps } from './SolanaForm';
import type { SafeWalletRequest } from '~/preload';

const txHex = '0200000001abcdef';
const transactionHex = '0200000001fedcba';
const psbtFormValues: UtxoFormValues = {
  recoverySource: 'psbt',
  krsProvider: '',
  userKey: 'user-key',
  backupKey: 'backup-key',
  bitgoKey: 'bitgo-key',
  walletPassphrase: 'wallet-passphrase',
  feeRate: null,
  blockHeight: null,
  apiKey: '',
  recoveryDestination: '',
  scan: 20,
  psbt: 'unsigned-psbt',
};
const blockchainFormValues: UtxoFormValues = {
  ...psbtFormValues,
  recoverySource: 'blockchain',
  apiKey: 'api-key',
  blockHeight: 3364600,
  recoveryDestination: 'destination',
  psbt: '',
};
const recover = vi.fn();
const writeFile = vi.fn();

type SolanaFormValues = Parameters<SolanaFormProps['onSubmit']>[0];

const solFormValues: SolanaFormValues = {
  backupKey: 'backup-key',
  bitgoKey: 'bitgo-key',
  krsProvider: '',
  recoveryDestination: 'destination',
  userKey: 'user-key',
  walletPassphrase: 'passphrase',
  publicKey: '',
  secretKey: '',
  apiKey: '',
};

vi.mock('./UtxoForm', async () => {
  const actual =
    await vi.importActual<typeof import('./UtxoForm')>('./UtxoForm');

  return {
    ...actual,
    UtxoForm: ({ onSubmit }: UtxoFormProps) => {
      const helpers = {
        setSubmitting: vi.fn(),
      } as unknown as FormikHelpers<UtxoFormValues>;

      return (
        <>
          <button
            type="button"
            onClick={() => void onSubmit(psbtFormValues, helpers)}
          >
            Recover Funds
          </button>
          <button
            type="button"
            onClick={() => void onSubmit(blockchainFormValues, helpers)}
          >
            Recover Blockchain Funds
          </button>
        </>
      );
    },
  };
});

const safeSessionState: [
  SafeWalletRequest | undefined,
  Dispatch<SetStateAction<SafeWalletRequest | undefined>>,
] = [undefined, vi.fn()];

function NavigationState() {
  const location = useLocation();
  return (
    <output data-testid="navigation-state">
      {JSON.stringify(location.state)}
    </output>
  );
}

vi.mock('./SolanaForm', async () => {
  const actual =
    await vi.importActual<typeof import('./SolanaForm')>('./SolanaForm');

  return {
    ...actual,
    SolanaForm: ({ onSubmit }: SolanaFormProps) => {
      const helpers = {
        setSubmitting: vi.fn(),
      } as unknown as FormikHelpers<SolanaFormValues>;

      return (
        <button
          type="button"
          onClick={() => void onSubmit(solFormValues, helpers)}
        >
          Recover Solana Funds
        </button>
      );
    },
  };
});

describe('NonBitGoRecoveryCoin PSBT recovery', () => {
  beforeEach(() => {
    writeFile.mockResolvedValue(undefined);
    window.commands = {
      setBitGoEnvironment: vi.fn().mockResolvedValue(undefined),
      recoverWithPsbt: vi.fn().mockResolvedValue({ txHex }),
      recover: recover.mockReset().mockResolvedValue({ transactionHex }),
      showSaveDialog: vi
        .fn()
        .mockResolvedValue({ filePath: '/tmp/recovery.json' }),
      writeFile,
    } as unknown as typeof window.commands;
    window.queries = {
      getChain: vi.fn().mockResolvedValue('btc'),
    } as unknown as typeof window.queries;
  });

  it('passes the signed PSBT txHex to the success route after saving JSON', async () => {
    const setAlert: Dispatch<SetStateAction<string | undefined>> = () =>
      undefined;
    const alertState: [
      string | undefined,
      Dispatch<SetStateAction<string | undefined>>,
    ] = [undefined, setAlert];

    render(
      <AlertBannerContext.Provider value={alertState}>
        <SafeRecoverySessionContext.Provider value={safeSessionState}>
          <MemoryRouter initialEntries={['/test/non-bitgo-recovery/btc']}>
            <Routes>
              <Route
                path="/:env/non-bitgo-recovery/:coin"
                element={<NonBitGoRecoveryCoin />}
              />
              <Route
                path="/:env/non-bitgo-recovery/:coin/success"
                element={<NavigationState />}
              />
            </Routes>
          </MemoryRouter>
        </SafeRecoverySessionContext.Provider>
      </AlertBannerContext.Provider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Recover Funds' }));

    await waitFor(() => {
      expect(screen.getByTestId('navigation-state').textContent).toBe(
        JSON.stringify({ txHex })
      );
    });

    expect(writeFile).toHaveBeenCalledWith(
      '/tmp/recovery.json',
      JSON.stringify({ txHex }, null, 2),
      { encoding: 'utf-8' }
    );
  });

  it('passes the backend transactionHex and Zcash block height', async () => {
    const setAlert: Dispatch<SetStateAction<string | undefined>> = () =>
      undefined;
    const alertState: [
      string | undefined,
      Dispatch<SetStateAction<string | undefined>>,
    ] = [undefined, setAlert];

    window.queries.getChain = vi.fn().mockResolvedValue('zec');

    render(
      <AlertBannerContext.Provider value={alertState}>
        <SafeRecoverySessionContext.Provider value={safeSessionState}>
          <MemoryRouter initialEntries={['/test/non-bitgo-recovery/zec']}>
            <Routes>
              <Route
                path="/:env/non-bitgo-recovery/:coin"
                element={<NonBitGoRecoveryCoin />}
              />
              <Route
                path="/:env/non-bitgo-recovery/:coin/success"
                element={<NavigationState />}
              />
            </Routes>
          </MemoryRouter>
        </SafeRecoverySessionContext.Provider>
      </AlertBannerContext.Provider>
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Recover Blockchain Funds' })
    );

    await waitFor(() => {
      expect(screen.getByTestId('navigation-state').textContent).toBe(
        JSON.stringify({ txHex: transactionHex })
      );
    });

    expect(recover).toHaveBeenCalledWith(
      'zec',
      expect.objectContaining({
        apiKey: 'api-key',
        blockHeight: 3364600,
        recoveryDestination: 'destination',
      })
    );
    expect(writeFile).toHaveBeenCalledWith(
      '/tmp/recovery.json',
      JSON.stringify({ transactionHex }, null, 2),
      { encoding: 'utf-8' }
    );
  });
});

describe('NonBitGoRecoveryCoin Solana recovery', () => {
  beforeEach(() => {
    writeFile.mockResolvedValue(undefined);
    window.commands = {
      setBitGoEnvironment: vi.fn().mockResolvedValue(undefined),
      recover: vi
        .fn()
        .mockResolvedValue({ transactionHex: '0200000001abcdef' }),
      showSaveDialog: vi
        .fn()
        .mockResolvedValue({ filePath: '/tmp/recovery.json' }),
      writeFile,
    } as unknown as typeof window.commands;
    window.queries = {
      getChain: vi.fn().mockResolvedValue('sol'),
    } as unknown as typeof window.queries;
  });

  it('passes the coin in navigation state to the success route', async () => {
    const setAlert: Dispatch<SetStateAction<string | undefined>> = () =>
      undefined;
    const alertState: [
      string | undefined,
      Dispatch<SetStateAction<string | undefined>>,
    ] = [undefined, setAlert];

    render(
      <AlertBannerContext.Provider value={alertState}>
        <SafeRecoverySessionContext.Provider value={safeSessionState}>
          <MemoryRouter initialEntries={['/test/non-bitgo-recovery/sol']}>
            <Routes>
              <Route
                path="/:env/non-bitgo-recovery/:coin"
                element={<NonBitGoRecoveryCoin />}
              />
              <Route
                path="/:env/non-bitgo-recovery/:coin/success"
                element={<NavigationState />}
              />
            </Routes>
          </MemoryRouter>
        </SafeRecoverySessionContext.Provider>
      </AlertBannerContext.Provider>
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Recover Solana Funds' })
    );

    await waitFor(() => {
      expect(screen.getByTestId('navigation-state').textContent).toBe(
        JSON.stringify({ coin: 'sol' })
      );
    });
  });
});

describe('NonBitGoRecoveryCoin Safe keycard routing', () => {
  const setSafeSession = vi.fn();
  const isSafeKeycard = vi.fn();
  const setBitGoEnvironment = vi.fn();

  function renderCoin(coin: string) {
    const alertState: [
      string | undefined,
      Dispatch<SetStateAction<string | undefined>>,
    ] = [undefined, vi.fn()];
    const sessionState: [
      SafeWalletRequest | undefined,
      Dispatch<SetStateAction<SafeWalletRequest | undefined>>,
    ] = [undefined, setSafeSession];
    render(
      <AlertBannerContext.Provider value={alertState}>
        <SafeRecoverySessionContext.Provider value={sessionState}>
          <MemoryRouter initialEntries={[`/test/non-bitgo-recovery/${coin}`]}>
            <Routes>
              <Route
                path="/:env/non-bitgo-recovery/:coin"
                element={<NonBitGoRecoveryCoin />}
              />
              <Route
                path="/:env/non-bitgo-recovery/:coin/safe"
                element={<output data-testid="safe-route" />}
              />
              <Route
                path="/:env/non-bitgo-recovery/:coin/success"
                element={<NavigationState />}
              />
            </Routes>
          </MemoryRouter>
        </SafeRecoverySessionContext.Provider>
      </AlertBannerContext.Provider>
    );
  }

  beforeEach(() => {
    setSafeSession.mockReset();
    isSafeKeycard.mockReset();
    setBitGoEnvironment.mockReset().mockResolvedValue(undefined);
    writeFile.mockResolvedValue(undefined);
    window.commands = {
      setBitGoEnvironment,
      recover: recover.mockReset().mockResolvedValue({ transactionHex }),
      showSaveDialog: vi
        .fn()
        .mockResolvedValue({ filePath: '/tmp/recovery.json' }),
      writeFile,
    } as unknown as typeof window.commands;
    window.queries = {
      getChain: vi.fn().mockResolvedValue('tbtc'),
      isSafeKeycard,
    } as unknown as typeof window.queries;
  });

  it('stores the keycard in memory and opens discovery for a Safe keycard', async () => {
    isSafeKeycard.mockResolvedValue(true);
    renderCoin('tbtc');

    fireEvent.click(
      screen.getByRole('button', { name: 'Recover Blockchain Funds' })
    );

    await waitFor(() => screen.getByTestId('safe-route'));
    expect(setSafeSession).toHaveBeenCalledWith(
      expect.objectContaining({
        derivationCoin: 'tbtc',
        recoverCoin: 'tbtc',
        mode: 'signed',
        password: 'wallet-passphrase',
      })
    );
    expect(recover).not.toHaveBeenCalled();
  });

  it('leaves a normal keycard on the standard flow', async () => {
    isSafeKeycard.mockResolvedValue(false);
    renderCoin('tbtc');

    fireEvent.click(
      screen.getByRole('button', { name: 'Recover Blockchain Funds' })
    );

    await waitFor(() =>
      expect(screen.getByTestId('navigation-state').textContent).toBe(
        JSON.stringify({ txHex: transactionHex })
      )
    );
    expect(setSafeSession).not.toHaveBeenCalled();
    expect(recover).toHaveBeenCalledTimes(1);
  });

  it('never asks about a Safe for a coin that is not enabled for Safes', async () => {
    renderCoin('tzec');

    fireEvent.click(
      screen.getByRole('button', { name: 'Recover Blockchain Funds' })
    );

    await waitFor(() => expect(recover).toHaveBeenCalledTimes(1));
    expect(isSafeKeycard).not.toHaveBeenCalled();
    expect(setSafeSession).not.toHaveBeenCalled();
  });

  it('does not start a recovery when the Safe check itself fails', async () => {
    isSafeKeycard.mockRejectedValue(new Error('keycard check failed'));
    renderCoin('tbtc');

    fireEvent.click(
      screen.getByRole('button', { name: 'Recover Blockchain Funds' })
    );

    await waitFor(() => expect(isSafeKeycard).toHaveBeenCalled());
    expect(recover).not.toHaveBeenCalled();
    expect(setSafeSession).not.toHaveBeenCalled();
    expect(screen.queryByTestId('safe-route')).toBeNull();
  });
});
