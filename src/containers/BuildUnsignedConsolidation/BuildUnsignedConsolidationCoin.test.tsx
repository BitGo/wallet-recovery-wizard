import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FormikHelpers } from 'formik';
import type { Dispatch, SetStateAction } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertBannerContext } from '~/contexts';
import { BuildUnsignedConsolidationCoin } from './BuildUnsignedConsolidationCoin';
import type { EcdsaFormValues } from './GenericEcdsaForm';

vi.mock('~/components/CoinsSelectAutocomplete', () => ({
  CoinsSelectAutocomplete: () => null,
}));

vi.mock('~/components/BackToHomeHelperText', () => ({
  BackToHomeHelperText: () => null,
}));

type GenericEcdsaFormProps = {
  onSubmit: (
    values: EcdsaFormValues,
    helpers: FormikHelpers<EcdsaFormValues>
  ) => void | Promise<void>;
};

const ecdsaFormValues: EcdsaFormValues = {
  walletType: 'cold',
  userKey: 'user-key',
  backupKey: 'backup-key',
  bitgoKey: 'bitgo-key',
  walletPassphrase: 'wallet-passphrase',
  startingScanIndex: 1,
  endingScanIndex: 21,
  seed: 'seed',
};

// ada and dot families share one case: both SDKs use the strict three-key
// check and both emit unsigned batches without txRequestId. The tao, sui and
// iota families stay on the original case and are out of scope here.
const branchCoins = ['ada', 'dot'] as const;

const recoverConsolidations = vi.fn<
  [coin: string, params: Record<string, unknown>],
  Promise<unknown>
>();
const writeFile = vi.fn<
  [path: string, content: string, opts?: unknown],
  Promise<void>
>();

vi.mock('./GenericEcdsaForm', () => ({
  GenericEcdsaForm: ({ onSubmit }: GenericEcdsaFormProps) => {
    // Only setSubmitting is reached before navigation in the success path.
    const helpers = {
      setSubmitting: vi.fn(),
    } as unknown as FormikHelpers<EcdsaFormValues>;
    return (
      <button
        type="button"
        onClick={() => void onSubmit(ecdsaFormValues, helpers)}
      >
        Consolidate Funds
      </button>
    );
  },
}));

function renderConsolidationForm({
  coin,
  setAlert,
}: {
  coin: string;
  setAlert: Dispatch<SetStateAction<string | undefined>>;
}) {
  const alertState: [
    string | undefined,
    Dispatch<SetStateAction<string | undefined>>,
  ] = [undefined, setAlert];
  return render(
    <AlertBannerContext.Provider value={alertState}>
      <MemoryRouter
        initialEntries={[`/test/build-unsigned-consolidation/${coin}`]}
      >
        <Routes>
          <Route
            path="/:env/build-unsigned-consolidation/:coin"
            element={<BuildUnsignedConsolidationCoin />}
          />
          <Route
            path="/:env/build-unsigned-consolidation/:coin/success"
            element={null}
          />
        </Routes>
      </MemoryRouter>
    </AlertBannerContext.Provider>
  );
}

describe('BuildUnsignedConsolidationCoin unsigned consolidation', () => {
  let idCounter = 0;
  const originalCrypto = globalThis.crypto;

  beforeEach(() => {
    vi.clearAllMocks();
    // Production runs in Electron with WebCrypto; jsdom's crypto lacks
    // randomUUID and is a getter-only property, so swap it deterministically.
    idCounter = 0;
    Object.defineProperty(globalThis, 'crypto', {
      value: { randomUUID: () => `generated-tx-request-id-${++idCounter}` },
      configurable: true,
    });
    recoverConsolidations.mockResolvedValue({
      // First entry carries an SDK-provided id (sui emits one); second entry
      // has none (dot/tao/iota SDKs omit it).
      txRequests: [
        { serializedTx: 'tx-one', txRequestId: 'sdk-provided-id' },
        { serializedTx: 'tx-two' },
      ],
    });
    writeFile.mockResolvedValue(undefined);
    window.commands = {
      setBitGoEnvironment: vi.fn().mockResolvedValue(undefined),
      recoverConsolidations,
      showSaveDialog: vi
        .fn()
        .mockResolvedValue({ filePath: '/tmp/consolidation.json' }),
      writeFile,
    } as unknown as typeof window.commands;
    window.queries = {
      getChain: vi.fn().mockImplementation((coin: string) => coin),
    } as unknown as typeof window.queries;
  });

  afterAll(() => {
    Object.defineProperty(globalThis, 'crypto', {
      value: originalCrypto,
      configurable: true,
    });
  });

  it.each(branchCoins)(
    'excludes user, backup and wallet passphrase keys so the SDK takes the unsigned sweep path (%s)',
    async coin => {
      // dot/tao SDKs compute isUnsignedSweep = !userKey && !backupKey &&
      // !walletPassphrase; any leftover secret key routes the call to the
      // signed recovery path and fails on the missing wallet passphrase
      // assertion. sui/iota SDKs ignore the keys, so stripping is a no-op.
      renderConsolidationForm({ coin, setAlert: vi.fn() });
      fireEvent.click(
        screen.getByRole('button', { name: 'Consolidate Funds' })
      );

      await waitFor(() => {
        expect(recoverConsolidations).toHaveBeenCalled();
      });
      expect(recoverConsolidations).toHaveBeenCalledWith(coin, {
        walletType: 'cold',
        bitgoKey: 'bitgo-key',
        startingScanIndex: 1,
        endingScanIndex: 21,
        seed: 'seed',
      });
    }
  );

  it.each(branchCoins)(
    'writes a unique txRequestId into every txRequest of the saved consolidation file (%s)',
    async coin => {
      // OVC keys MPC signers by txRequestId; entries without one collide on
      // the same undefined key, so a multi-transaction consolidation fails
      // with "Signing key has already been loaded" in OVC. SDK-provided ids
      // (sui) must be preserved, not overwritten. The id stamping reuses the
      // ada #696 implementation verbatim, as grouped with dot in this case.
      renderConsolidationForm({ coin, setAlert: vi.fn() });
      fireEvent.click(
        screen.getByRole('button', { name: 'Consolidate Funds' })
      );

      await waitFor(() => {
        expect(writeFile).toHaveBeenCalled();
      });
      const saved = JSON.parse(writeFile.mock.calls[0][1]) as {
        txRequests: { txRequestId?: string }[];
      };
      const ids = saved.txRequests.map(txReq => txReq.txRequestId);
      expect(ids).toEqual(['sdk-provided-id', 'generated-tx-request-id-1']);
    }
  );
});
