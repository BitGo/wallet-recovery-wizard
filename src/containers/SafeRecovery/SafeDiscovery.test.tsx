import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { Fragment, StrictMode } from 'react';
import type { ComponentType, Dispatch, ReactNode, SetStateAction } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertBannerContext, SafeRecoverySessionContext } from '~/contexts';
import type {
  SafeDiscoveryRow,
  SafeRecoveryProgress,
  SafeWalletRequest,
} from '~/preload';
import { SafeDiscovery } from './SafeDiscovery';
import { toDiscoveryRow } from './useSafeDiscovery';

const session: SafeWalletRequest = {
  derivationCoin: 'tbtc',
  recoverCoin: 'tbtc',
  mode: 'signed',
  baseParams: { recoveryDestination: 'destination' },
  keycard: { boxA: 'a', boxB: 'b', boxC: 'c' },
  password: 'SECRET-PASSWORD',
};

const funded = (account: number): SafeDiscoveryRow => ({
  slot: 'secp256k1Multisig',
  account,
  status: 'funded',
});
const empty = (account: number): SafeDiscoveryRow => ({
  slot: 'secp256k1Multisig',
  account,
  status: 'empty',
});
const failed = (account: number, error: string): SafeDiscoveryRow => ({
  slot: 'secp256k1Multisig',
  account,
  status: 'error',
  error,
});

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
};
const defer = <T,>(): Deferred<T> => Promise.withResolvers<T>();

const discoverSafeWallets = vi.fn();
const recoverSafeWallet = vi.fn();
const cancelSafeRecovery = vi.fn();
const showSaveDialog = vi.fn();
const writeFile = vi.fn();
const unsubscribe = vi.fn();
let emitProgress: (progress: SafeRecoveryProgress) => void;
const setAlert = vi.fn();

function Success() {
  const location = useLocation();
  return (
    <output data-testid="success">
      {location.pathname} {JSON.stringify(location.state)}
    </output>
  );
}

function renderScreen(
  withSession: SafeWalletRequest | undefined = session,
  Wrapper: ComponentType<{ children: ReactNode }> = Fragment
) {
  const alertState: [
    string | undefined,
    Dispatch<SetStateAction<string | undefined>>,
  ] = [undefined, setAlert];
  const sessionState: [
    SafeWalletRequest | undefined,
    Dispatch<SetStateAction<SafeWalletRequest | undefined>>,
  ] = [withSession, vi.fn()];
  return render(
    <Wrapper>
      <AlertBannerContext.Provider value={alertState}>
        <SafeRecoverySessionContext.Provider value={sessionState}>
          <MemoryRouter initialEntries={['/test/non-bitgo-recovery/tbtc/safe']}>
            <Routes>
              <Route
                path="/:env/non-bitgo-recovery/:coin/safe"
                element={<SafeDiscovery />}
              />
              <Route
                path="/:env/non-bitgo-recovery/:coin/success"
                element={<Success />}
              />
              <Route
                path="/:env/non-bitgo-recovery"
                element={<output data-testid="index" />}
              />
              <Route
                path="/:env/non-bitgo-recovery/:coin"
                element={<output data-testid="form" />}
              />
            </Routes>
          </MemoryRouter>
        </SafeRecoverySessionContext.Provider>
      </AlertBannerContext.Provider>
    </Wrapper>
  );
}

beforeEach(() => {
  discoverSafeWallets.mockReset();
  recoverSafeWallet.mockReset();
  cancelSafeRecovery.mockReset().mockResolvedValue(undefined);
  showSaveDialog.mockReset().mockResolvedValue({ filePath: '/tmp/out.json' });
  writeFile.mockReset().mockResolvedValue(undefined);
  unsubscribe.mockReset();
  setAlert.mockReset();
  window.commands = {
    discoverSafeWallets,
    recoverSafeWallet,
    cancelSafeRecovery,
    showSaveDialog,
    writeFile,
  } as unknown as typeof window.commands;
  window.queries = {
    getChain: vi.fn().mockResolvedValue('tbtc'),
  } as unknown as typeof window.queries;
  window.events = {
    onSafeRecoveryProgress: vi.fn((callback: typeof emitProgress) => {
      emitProgress = callback;
      return unsubscribe;
    }),
  };
});

describe('toDiscoveryRow', () => {
  it('keeps funded, empty and error rows', () => {
    expect(toDiscoveryRow(funded(0))).toEqual(funded(0));
    expect(toDiscoveryRow(empty(1))).toEqual(empty(1));
    expect(toDiscoveryRow(failed(2, 'boom'))).toEqual(failed(2, 'boom'));
  });

  it('drops sweep statuses that discovery never emits', () => {
    expect(
      toDiscoveryRow({
        slot: 'secp256k1Multisig',
        account: 0,
        status: 'recovered',
      })
    ).toBeUndefined();
    expect(
      toDiscoveryRow({
        slot: 'secp256k1Multisig',
        account: 0,
        status: 'stopped',
      })
    ).toBeUndefined();
  });
});

describe('SafeDiscovery', () => {
  it('goes back to the coin list when there is no session', () => {
    renderScreen(null as unknown as undefined);

    expect(screen.getByTestId('index')).toBeTruthy();
    expect(discoverSafeWallets).not.toHaveBeenCalled();
  });

  it('scans from account 0 with the keycard and password it was given', async () => {
    discoverSafeWallets.mockResolvedValue([]);
    renderScreen();

    await waitFor(() => expect(discoverSafeWallets).toHaveBeenCalledTimes(1));
    expect(discoverSafeWallets).toHaveBeenCalledWith({
      ...session,
      startAccount: 0,
    });
  });

  it('shows progress while scanning and lists funded wallets as they stream in', async () => {
    const scan = defer<SafeDiscoveryRow[]>();
    discoverSafeWallets.mockReturnValue(scan.promise);
    renderScreen();

    expect(
      await screen.findByText(/Scanning for wallets with funds/)
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();

    await act(() => {
      emitProgress(empty(0));
      emitProgress(funded(1));
    });

    expect(screen.getByText(/2 checked, 1 found/)).toBeTruthy();
    expect(screen.getByText('Wallet 1')).toBeTruthy();
    expect(screen.queryByText('Wallet 0')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Recover wallet 1' })
    ).toBeTruthy();

    await act(() => {
      scan.resolve([empty(0), funded(1), empty(2)]);
    });
    expect(await screen.findByText('Scan complete.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
  });

  it('shows the empty state when no wallet has funds', async () => {
    discoverSafeWallets.mockResolvedValue([empty(0), empty(1)]);
    renderScreen();

    expect(
      await screen.findByText(
        'No wallets with funds found in the scanned range.'
      )
    ).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('never shows an error row as an empty wallet', async () => {
    discoverSafeWallets.mockResolvedValue([
      funded(0),
      failed(1, 'provider down'),
    ]);
    renderScreen();

    expect(
      await screen.findByText(/1 wallet could not be scanned: provider down/)
    ).toBeTruthy();
    expect(
      screen.queryByText('No wallets with funds found in the scanned range.')
    ).toBeNull();
    expect(screen.queryByText('Scan complete.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.getByText('Wallet 0')).toBeTruthy();
  });

  it('stops the scan, says so, and offers to scan again', async () => {
    const scan = defer<SafeDiscoveryRow[]>();
    discoverSafeWallets.mockReturnValue(scan.promise);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(cancelSafeRecovery).toHaveBeenCalledTimes(1);

    await act(() => {
      scan.resolve([funded(0)]);
    });
    expect(await screen.findByText('Scan stopped.')).toBeTruthy();
    expect(screen.getByText('Wallet 0')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Scan again' })).toBeTruthy();
  });

  it('keeps wallets found so far when the scan fails, and retries', async () => {
    const first = defer<SafeDiscoveryRow[]>();
    discoverSafeWallets.mockReturnValueOnce(first.promise);
    discoverSafeWallets.mockResolvedValueOnce([funded(0), funded(1)]);
    renderScreen();

    await screen.findByRole('button', { name: 'Stop' });
    await act(() => {
      emitProgress(funded(0));
    });
    await act(() => {
      first.reject(new Error('provider unavailable'));
    });

    expect(await screen.findByText('provider unavailable')).toBeTruthy();
    expect(screen.getByText('Wallet 0')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Wallet 1')).toBeTruthy();
    expect(screen.getByText('Wallet 0')).toBeTruthy();
    expect(screen.queryByText('provider unavailable')).toBeNull();
    expect(discoverSafeWallets).toHaveBeenCalledTimes(2);
  });

  it('stops listening for progress once the scan ends', async () => {
    discoverSafeWallets.mockResolvedValue([]);
    renderScreen();

    await screen.findByText(/No wallets with funds/);
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('starts a single scan when React StrictMode mounts the screen twice', async () => {
    discoverSafeWallets.mockResolvedValue([funded(0)]);
    renderScreen(session, StrictMode);

    await screen.findByText('Scan complete.');
    expect(discoverSafeWallets).toHaveBeenCalledTimes(1);
  });

  it('cancels a running scan when the user leaves the screen', async () => {
    discoverSafeWallets.mockReturnValue(defer<SafeDiscoveryRow[]>().promise);
    const { unmount } = renderScreen();

    await screen.findByRole('button', { name: 'Stop' });
    unmount();

    expect(cancelSafeRecovery).toHaveBeenCalled();
  });

  it('recovers one wallet: saves the file and opens the success page', async () => {
    discoverSafeWallets.mockResolvedValue([funded(3)]);
    recoverSafeWallet.mockResolvedValue({ transactionHex: 'abcd' });
    renderScreen();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Recover wallet 3' })
    );

    await waitFor(() =>
      expect(screen.getByTestId('success').textContent).toContain(
        '/test/non-bitgo-recovery/tbtc/success {"txHex":"abcd"}'
      )
    );
    expect(recoverSafeWallet).toHaveBeenCalledWith({
      ...session,
      target: { slot: 'secp256k1Multisig', account: 3 },
    });
    expect(writeFile).toHaveBeenCalledWith(
      '/tmp/out.json',
      JSON.stringify({ transactionHex: 'abcd' }, null, 2),
      { encoding: 'utf-8' }
    );
  });

  it('serialises bigint amounts instead of failing the save', async () => {
    discoverSafeWallets.mockResolvedValue([funded(0)]);
    recoverSafeWallet.mockResolvedValue({ txHex: 'ab', amount: 10n });
    renderScreen();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Recover wallet 0' })
    );

    await waitFor(() => expect(writeFile).toHaveBeenCalled());
    expect(writeFile.mock.calls[0][1]).toContain('"amount": "10"');
  });

  it('shows the alert and stays on the screen when saving is cancelled', async () => {
    discoverSafeWallets.mockResolvedValue([funded(0)]);
    recoverSafeWallet.mockResolvedValue({ transactionHex: 'abcd' });
    showSaveDialog.mockResolvedValue({ filePath: undefined });
    renderScreen();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Recover wallet 0' })
    );

    await waitFor(() =>
      expect(setAlert).toHaveBeenCalledWith('No file path selected')
    );
    expect(writeFile).not.toHaveBeenCalled();
    expect(screen.queryByTestId('success')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Recover wallet 0' })
    ).toBeTruthy();
  });

  it('rejects a recovery result that holds no transaction', async () => {
    discoverSafeWallets.mockResolvedValue([funded(0)]);
    recoverSafeWallet.mockResolvedValue({ inputs: [] });
    renderScreen();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Recover wallet 0' })
    );

    await waitFor(() =>
      expect(setAlert).toHaveBeenCalledWith(
        'Fully-signed recovery transaction not detected.'
      )
    );
    expect(showSaveDialog).not.toHaveBeenCalled();
  });

  it('shows the engine error and re-enables Recover when recovery fails', async () => {
    discoverSafeWallets.mockResolvedValue([funded(0)]);
    recoverSafeWallet.mockRejectedValue(new Error('Nothing to recover'));
    renderScreen();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Recover wallet 0' })
    );

    await waitFor(() =>
      expect(setAlert).toHaveBeenCalledWith('Nothing to recover')
    );
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Recover wallet 0',
      }).disabled
    ).toBe(false);
  });

  it('disables every Recover button while one wallet is recovering', async () => {
    const recovery = defer<unknown>();
    discoverSafeWallets.mockResolvedValue([funded(0), funded(1)]);
    recoverSafeWallet.mockReturnValue(recovery.promise);
    renderScreen();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Recover wallet 0' })
    );

    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', {
          name: 'Recover wallet 1',
        }).disabled
      ).toBe(true)
    );
    expect(screen.getByText('Recovering...')).toBeTruthy();
    await act(() => {
      recovery.reject(new Error('done'));
    });
  });

  it('links back to the keycard form', async () => {
    discoverSafeWallets.mockResolvedValue([]);
    renderScreen();

    fireEvent.click(await screen.findByRole('link', { name: 'Back' }));

    expect(await screen.findByTestId('form')).toBeTruthy();
  });
});
