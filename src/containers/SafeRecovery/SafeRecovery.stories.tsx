import { ComponentMeta, ComponentStoryObj } from '@storybook/react';
import { Route, Routes } from 'react-router-dom';
import { SafeRecoverySessionContext } from '~/contexts';
import type {
  SafeDiscoveryRow,
  SafeRecoveryProgress,
  SafeWalletRequest,
} from '~/preload';
import App from '../App';
import { UnauthenticatedPageLayout } from '../Auth';
import { SafeDiscovery } from './SafeDiscovery';

const session: SafeWalletRequest = {
  derivationCoin: 'tbtc',
  recoverCoin: 'tbtc',
  mode: 'signed',
  baseParams: {},
  keycard: { boxA: 'a', boxB: 'b', boxC: 'c' },
  password: 'story-password',
};

const row = (
  account: number,
  status: SafeDiscoveryRow['status'],
  error?: string
): SafeDiscoveryRow => ({
  slot: 'secp256k1Multisig',
  account,
  status,
  ...(error ? { error } : {}),
});

type Scan = {
  streamed: SafeRecoveryProgress[];
  result?: SafeDiscoveryRow[];
  failure?: string;
};

function stubBridges({ streamed, result, failure }: Scan) {
  Object.defineProperty(window, 'commands', {
    configurable: true,
    value: {
      discoverSafeWallets: () => {
        if (failure) return Promise.reject(new Error(failure));
        return result ? Promise.resolve(result) : new Promise(() => undefined);
      },
      cancelSafeRecovery: () => Promise.resolve(),
    },
  });
  Object.defineProperty(window, 'events', {
    configurable: true,
    value: {
      onSafeRecoveryProgress: (callback: (p: SafeRecoveryProgress) => void) => {
        const timer = setTimeout(() => streamed.forEach(callback), 50);
        return () => clearTimeout(timer);
      },
    },
  });
}

function DiscoveryStory({ scan }: { scan: Scan }) {
  stubBridges(scan);
  return (
    <SafeRecoverySessionContext.Provider value={[session, () => undefined]}>
      <Routes>
        <Route
          path="/:env/non-bitgo-recovery/*"
          element={
            <UnauthenticatedPageLayout
              Title="Non-BitGo Recovery"
              Description="Use your self-managed hot wallet recovery key card to create and
            broadcast a transaction without relying on BitGo."
            />
          }
        >
          <Route path=":coin/safe" element={<SafeDiscovery />} />
        </Route>
      </Routes>
    </SafeRecoverySessionContext.Provider>
  );
}

const meta: ComponentMeta<typeof DiscoveryStory> = {
  component: DiscoveryStory,
  parameters: {
    layout: 'fullscreen',
    reactRouter: {
      initialEntries: ['/test/non-bitgo-recovery/tbtc/safe'],
    },
  },
};

export default meta;

type Story = ComponentStoryObj<typeof DiscoveryStory>;

export const KeycardForm: ComponentStoryObj<typeof App> = {
  render: () => <App />,
  parameters: {
    layout: 'fullscreen',
    reactRouter: { initialEntries: ['/test/non-bitgo-recovery/tbtc'] },
  },
};

export const Scanning: Story = {
  args: {
    scan: { streamed: [row(0, 'empty'), row(1, 'funded')] },
  },
};

export const FundedWallets: Story = {
  args: {
    scan: {
      streamed: [],
      result: [row(0, 'funded'), row(1, 'empty'), row(2, 'funded')].concat(
        [3, 4, 5, 6, 7].map(account => row(account, 'empty'))
      ),
    },
  },
};

export const NoWalletsWithFunds: Story = {
  args: {
    scan: {
      streamed: [],
      result: [0, 1, 2, 3, 4].map(account => row(account, 'empty')),
    },
  },
};

export const WalletCouldNotBeScanned: Story = {
  args: {
    scan: {
      streamed: [],
      result: [row(0, 'funded'), row(1, 'error', 'provider unavailable')],
    },
  },
};

export const ScanFailed: Story = {
  args: { scan: { streamed: [], failure: 'wrong password' } },
};
