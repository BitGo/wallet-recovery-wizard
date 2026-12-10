// @vitest-environment node
// Regression test for CSHLD-2574: unsigned HBAR sweeps failed because
// AccountBalanceQuery was removed from Hedera consensus nodes in v0.77.
// recover() must now be served by the mirror-node REST implementation
// installed by installMirrorNodeAccountBalance().
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { Hbar } from '@bitgo/sdk-coin-hbar';
import type { HbarAccountBalance } from './hbarMirrorBalance';
import {
  tinybarsToHbars,
  installMirrorNodeAccountBalance,
} from './hbarMirrorBalance';

type GetAccountBalance = (accountId: string) => Promise<HbarAccountBalance>;

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: () => JSON.stringify(body),
  };
}

/** Serve `balance` tinybars, then the given token-relationship pages. */
function mockMirrorNode(
  balance: number,
  tokenPages: Record<string, unknown> = {},
  status = 200
) {
  fetchMock.mockImplementation((url: string) => {
    if (url.includes('/tokens')) {
      const page = Object.keys(tokenPages).find(pattern =>
        url.includes(pattern)
      );
      return jsonResponse(
        status,
        page ? tokenPages[page] : { tokens: [], links: { next: null } }
      );
    }
    return jsonResponse(status, { balance: { balance, tokens: [] } });
  });
}

const prodCoin = { bitgo: { getEnv: () => 'prod' } } as never;

describe('tinybarsToHbars', () => {
  it.each([
    ['0', '0'],
    ['1', '0.00000001'],
    ['100000000', '1'],
    ['123456789', '1.23456789'],
    // above Number.MAX_SAFE_INTEGER: no precision loss
    ['9007199254740993', '90071992.54740993'],
  ])('converts %s tinybars to %s hbar', (tinybars, hbars) => {
    expect(tinybarsToHbars(tinybars)).toBe(hbars);
  });
});

describe('installMirrorNodeAccountBalance', () => {
  // Saved to restore the prototype method after this suite patches it.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const originalGetAccountBalance = Hbar.prototype.getAccountBalance;
  let getAccountBalance: GetAccountBalance;

  beforeAll(() => {
    globalThis.fetch = fetchMock;
    installMirrorNodeAccountBalance();
    getAccountBalance = Hbar.prototype.getAccountBalance.bind(
      prodCoin
    ) as GetAccountBalance;
  });

  afterAll(() => {
    Hbar.prototype.getAccountBalance = originalGetAccountBalance;
    // The fetch global's type does not resolve under the electron tsconfig.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    globalThis.fetch = realFetch;
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  it('reads the balance from the mainnet mirror node', async () => {
    mockMirrorNode(123456789);

    const balance = await getAccountBalance('0.0.10');

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://mainnet.mirrornode.hedera.com/api/v1/accounts/0.0.10'
    );
    expect(balance.hbars).toBe('1.23456789');
    expect(balance.tokens).toEqual([]);
  });

  it('targets the testnet mirror node outside prod', async () => {
    mockMirrorNode(1);

    const testnetCoin = { bitgo: { getEnv: () => 'test' } } as never;
    const getTestnetBalance = Hbar.prototype.getAccountBalance.bind(
      testnetCoin
    ) as GetAccountBalance;

    const balance = await getTestnetBalance('0.0.2');

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://testnet.mirrornode.hedera.com/api/v1/accounts/0.0.2'
    );
    expect(balance.hbars).toBe('0.00000001');
  });

  it('collects token balances across pages', async () => {
    mockMirrorNode(100000000, {
      'page=2': {
        tokens: [{ token_id: '0.0.222', balance: 9, decimals: 0 }],
        links: { next: null },
      },
      '/tokens': {
        tokens: [{ token_id: '0.0.111', balance: 7, decimals: 2 }],
        links: { next: '/api/v1/accounts/0.0.10/tokens?limit=1000&page=2' },
      },
    });

    const balance = await getAccountBalance('0.0.10');

    expect(balance.tokens).toEqual([
      { tokenId: '0.0.111', balance: '7', decimals: 2 },
      { tokenId: '0.0.222', balance: '9', decimals: 0 },
    ]);
  });

  it('keeps exact tinybar precision above Number.MAX_SAFE_INTEGER', async () => {
    // The raw JSON text must carry the exact integer; a JS double literal
    // would already be rounded before the re-quoting in fetchFromMirrorNode.
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/tokens')) {
        return jsonResponse(200, { tokens: [], links: { next: null } });
      }
      return {
        ok: true,
        status: 200,
        text: () => '{"balance":{"balance":9007199254740993,"tokens":[]}}',
      };
    });

    const balance = await getAccountBalance('0.0.10');

    expect(balance.hbars).toBe('90071992.54740993');
  });

  it('fails fast without retrying when the account does not exist', async () => {
    mockMirrorNode(0, {}, 404);

    await expect(getAccountBalance('0.0.999999998')).rejects.toThrow(
      /^Failed to get account balance, error: mirror node returned 404/
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries transient mirror node failures', async () => {
    let calls = 0;
    fetchMock.mockImplementation((url: string) => {
      calls += 1;
      if (calls === 1) {
        return jsonResponse(503, {});
      }
      if (url.includes('/tokens')) {
        return jsonResponse(200, { tokens: [], links: { next: null } });
      }
      return jsonResponse(200, { balance: { balance: 100000000, tokens: [] } });
    });

    const balance = await getAccountBalance('0.0.10');

    expect(balance.hbars).toBe('1');
    expect(fetchMock).toHaveBeenCalledTimes(3); // retry + account + tokens page
  });
});
