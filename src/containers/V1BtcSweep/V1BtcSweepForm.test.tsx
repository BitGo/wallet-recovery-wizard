import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { V1BtcSweepForm, V1BtcSweepFormValues } from './V1BtcSweepForm';
import { V1Unspent } from './types';

const unspents: V1Unspent[] = [
  {
    tx_hash: '456ef223fbedfb4966853f22a1d3d962b24d3b91703b7434eacdd24a3b387157',
    tx_output_n: 0,
    value: 32500000,
    redeemScript: '5221...53ae',
  },
];

function fillRequiredFields(container: HTMLElement, walletId = 'wallet-id') {
  fireEvent.change(
    container.querySelector('input[name="walletId"]') as HTMLInputElement,
    { target: { value: walletId } }
  );
  fireEvent.change(
    container.querySelector(
      'input[name="walletPassphrase"]'
    ) as HTMLInputElement,
    { target: { value: 'passphrase' } }
  );
  fireEvent.change(
    container.querySelector(
      'input[name="encryptedUserKey"]'
    ) as HTMLInputElement,
    { target: { value: 'encrypted-user-key' } }
  );
  fireEvent.change(
    container.querySelector(
      'input[name="destinationAddress"]'
    ) as HTMLInputElement,
    { target: { value: '2N3L9cu9WN2Df7Xvb1Y8owokuDVj5Hdyv4i' } }
  );
  fireEvent.change(
    container.querySelector('input[name="otp"]') as HTMLInputElement,
    { target: { value: '123456' } }
  );
}

describe('V1BtcSweepForm', () => {
  it('fetches unspents and submits the fetched list', async () => {
    const onSubmit = vi.fn();
    const onFetchUnspents = vi.fn().mockResolvedValue(unspents);

    const { container } = render(
      <MemoryRouter>
        <V1BtcSweepForm onSubmit={onSubmit} onFetchUnspents={onFetchUnspents} />
      </MemoryRouter>
    );

    fillRequiredFields(container);
    fireEvent.click(screen.getByRole('button', { name: /fetch from wallet/i }));

    expect(await screen.findByText(/fetched 1 unspents/i)).not.toBeNull();
    expect(onFetchUnspents).toHaveBeenCalledWith('wallet-id');

    fireEvent.click(screen.getByRole('button', { name: /sweep funds/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const submitted = onSubmit.mock.calls[0][0] as V1BtcSweepFormValues;
    expect(submitted.unspents).toEqual(unspents);
  });

  it('blocks submit when the wallet id changes after fetching', async () => {
    const onSubmit = vi.fn();
    const onFetchUnspents = vi.fn().mockResolvedValue(unspents);

    const { container } = render(
      <MemoryRouter>
        <V1BtcSweepForm onSubmit={onSubmit} onFetchUnspents={onFetchUnspents} />
      </MemoryRouter>
    );

    fillRequiredFields(container, 'wallet-id');
    fireEvent.click(screen.getByRole('button', { name: /fetch from wallet/i }));
    await screen.findByText(/fetched 1 unspents/i);

    fireEvent.change(
      container.querySelector('input[name="walletId"]') as HTMLInputElement,
      { target: { value: 'other-wallet-id' } }
    );
    fireEvent.click(screen.getByRole('button', { name: /sweep funds/i }));

    expect(
      await screen.findByText(/wallet id changed since unspents were fetched/i)
    ).not.toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the fetch error without clearing the form', async () => {
    const onSubmit = vi.fn();
    const onFetchUnspents = vi
      .fn()
      .mockResolvedValue(new Error('Wallet not found'));

    const { container } = render(
      <MemoryRouter>
        <V1BtcSweepForm onSubmit={onSubmit} onFetchUnspents={onFetchUnspents} />
      </MemoryRouter>
    );

    fillRequiredFields(container);
    fireEvent.click(screen.getByRole('button', { name: /fetch from wallet/i }));

    expect(await screen.findByText(/wallet not found/i)).not.toBeNull();
    expect(
      (container.querySelector('input[name="walletId"]') as HTMLInputElement)
        .value
    ).toBe('wallet-id');
  });
});
