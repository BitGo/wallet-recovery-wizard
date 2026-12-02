import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { useSafeRecoverySession } from '~/contexts';
import type { SafeWalletRequest } from '~/preload';
import { SafeRecoverySessionProvider } from './SafeRecoverySessionProvider';

const request: SafeWalletRequest = {
  derivationCoin: 'btc',
  recoverCoin: 'btc',
  mode: 'signed',
  baseParams: {},
  keycard: { boxA: 'a', boxB: 'b', boxC: 'c' },
  password: 'SECRET-PASSWORD',
};

const base = '/test/non-bitgo-recovery/btc';

function Probe() {
  const [session, setSession] = useSafeRecoverySession();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="password">{session?.password ?? 'none'}</output>
      <button type="button" onClick={() => setSession(request)}>
        store
      </button>
      <button type="button" onClick={() => navigate(`${base}/safe`)}>
        to discovery
      </button>
      <button type="button" onClick={() => navigate(`${base}/success`)}>
        to success
      </button>
      <button type="button" onClick={() => navigate(base)}>
        to form
      </button>
    </>
  );
}

function renderRoutes() {
  return render(
    <MemoryRouter initialEntries={[base]}>
      <Routes>
        <Route path="/:env/non-bitgo-recovery">
          <Route element={<SafeRecoverySessionProvider />}>
            <Route path=":coin" element={<Probe />} />
            <Route path=":coin/safe" element={<Probe />} />
            <Route path=":coin/success" element={<Probe />} />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('SafeRecoverySessionProvider', () => {
  it('keeps the keycard session when moving from the form to discovery', () => {
    renderRoutes();

    fireEvent.click(screen.getByText('store'));
    fireEvent.click(screen.getByText('to discovery'));

    expect(screen.getByTestId('password').textContent).toBe('SECRET-PASSWORD');
  });

  it('drops the keycard session on the success page', () => {
    renderRoutes();

    fireEvent.click(screen.getByText('store'));
    fireEvent.click(screen.getByText('to discovery'));
    fireEvent.click(screen.getByText('to success'));

    expect(screen.getByTestId('password').textContent).toBe('none');
  });

  it('drops the keycard session when going back to the form', () => {
    renderRoutes();

    fireEvent.click(screen.getByText('store'));
    fireEvent.click(screen.getByText('to discovery'));
    fireEvent.click(screen.getByText('to form'));

    expect(screen.getByTestId('password').textContent).toBe('none');
  });
});
