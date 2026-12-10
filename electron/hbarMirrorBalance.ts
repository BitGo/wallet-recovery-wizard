/**
 * Mirror-node-backed account balances for HBAR coins.
 *
 * Hedera consensus nodes removed the cryptoGetAccountBalance query
 * (AccountBalanceQuery in @hashgraph/sdk) in release v0.77; mainnet cut over
 * on 2026-09-29. @bitgo/sdk-coin-hbar still reads recovery balances through
 * that query with @hashgraph/sdk 2.72.0, so every balance request fails with
 * BUSY or TIMEOUT and unsigned HBAR sweeps cannot be built (CSHLD-2574).
 *
 * installMirrorNodeAccountBalance() replaces Hbar.prototype.getAccountBalance
 * with a mirror-node REST implementation, which is the supported balance
 * source since v0.77. Hbar, Thbar and every HbarToken coin share this
 * prototype, so all recover() paths are covered.
 *
 * Remove this module when @bitgo/sdk-coin-hbar fetches balances from the
 * mirror node itself.
 */

import { Hbar } from '@bitgo/sdk-coin-hbar';
import { setTimeout as sleep } from 'node:timers/promises';

const MIRROR_NODE_BASE_URLS = {
  prod: 'https://mainnet.mirrornode.hedera.com',
  test: 'https://testnet.mirrornode.hedera.com',
} as const;

const MAX_FETCH_ATTEMPTS = 3;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_TOKEN_PAGES = 25;
const TINYBARS_PER_HBAR = 100_000_000n;

/**
 * Same shape as @hashgraph/sdk's AccountBalanceJson, which recover()
 * consumes: `hbars` parses through Hbar.fromString(), and token transfers
 * look up `tokens` by tokenId.
 */
export interface HbarAccountBalance {
  hbars: string;
  tokens: { tokenId: string; balance: string; decimals: number }[];
}

/** Matches the access recover() has through the Hbar base coin. */
type HbarCoinWithBitGo = { bitgo: { getEnv(): string } };

interface MirrorNodeAccountResponse {
  balance: { balance: string };
}

interface MirrorNodeTokenRelationship {
  token_id: string;
  balance: string;
  decimals: string;
}

interface MirrorNodeTokensResponse {
  tokens: MirrorNodeTokenRelationship[];
  links: { next: string | null };
}

class MirrorNodeFetchError extends Error {
  constructor(message: string, public readonly retryable: boolean) {
    super(message);
  }
}

async function fetchFromMirrorNode(url: string): Promise<unknown> {
  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= MAX_FETCH_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (response.status === 404) {
        // The account or token relationship does not exist; retrying
        // cannot change that.
        throw new MirrorNodeFetchError(
          `mirror node returned 404 for ${url}`,
          false
        );
      }
      if (!response.ok) {
        // Only 5xx responses are transient; other 4xx cannot succeed on retry.
        throw new MirrorNodeFetchError(
          `mirror node returned status ${response.status} for ${url}`,
          response.status >= 500
        );
      }
      const text = await response.text();
      // Mirror nodes serialize balances and decimals as bare JSON numbers.
      // Re-quote them before parsing so balances above Number.MAX_SAFE_INTEGER
      // (about 90k hbar in tinybars) keep their exact tinybar value.
      return JSON.parse(
        text.replace(
          /("(?:balance|decimals)"):\s*(-?\d+(?:\.\d+)?)/g,
          '$1:"$2"'
        )
      );
    } catch (error) {
      lastError = error as Error;
      const retryable =
        !(error instanceof MirrorNodeFetchError) || error.retryable;
      if (!retryable) {
        throw error;
      }
      if (attempt < MAX_FETCH_ATTEMPTS) {
        await sleep(1000 * attempt);
      }
    }
  }
  throw lastError;
}

/**
 * Convert an integer tinybar amount into a decimal hbar string (e.g.
 * "1.23456789"), the format recover() expects to parse with
 * Hbar.fromString().
 */
export function tinybarsToHbars(tinybars: string): string {
  const value = BigInt(tinybars);
  const sign = value < 0n ? '-' : '';
  const absolute = value < 0n ? -value : value;
  const hbars = absolute / TINYBARS_PER_HBAR;
  const fraction = (absolute % TINYBARS_PER_HBAR)
    .toString()
    .padStart(8, '0')
    .replace(/0+$/, '');
  return `${sign}${hbars}${fraction ? `.${fraction}` : ''}`;
}

async function fetchTokenRelationships(
  baseUrl: string,
  accountId: string
): Promise<HbarAccountBalance['tokens']> {
  const tokens: HbarAccountBalance['tokens'] = [];
  let next: string | null = `/api/v1/accounts/${accountId}/tokens?limit=1000`;
  for (let page = 0; next && page < MAX_TOKEN_PAGES; page++) {
    const response = (await fetchFromMirrorNode(
      `${baseUrl}${next}`
    )) as MirrorNodeTokensResponse;
    for (const token of response.tokens ?? []) {
      tokens.push({
        tokenId: token.token_id,
        balance: token.balance,
        decimals: Number(token.decimals),
      });
    }
    next = response.links?.next ?? null;
  }
  return tokens;
}

async function getAccountBalanceFromMirrorNode(
  baseUrl: string,
  accountId: string
): Promise<HbarAccountBalance> {
  const account = (await fetchFromMirrorNode(
    `${baseUrl}/api/v1/accounts/${accountId}`
  )) as MirrorNodeAccountResponse;
  if (typeof account?.balance?.balance !== 'string') {
    throw new MirrorNodeFetchError(
      `mirror node response for ${accountId} has no balance`,
      false
    );
  }
  return {
    hbars: tinybarsToHbars(account.balance.balance),
    tokens: await fetchTokenRelationships(baseUrl, accountId),
  };
}

/**
 * Replace Hbar.prototype.getAccountBalance with a mirror-node
 * implementation. Call once before any HBAR coin is registered.
 */
export function installMirrorNodeAccountBalance(): void {
  Hbar.prototype.getAccountBalance = async function (
    this: Hbar & HbarCoinWithBitGo,
    accountId: string
  ): Promise<HbarAccountBalance> {
    const baseUrl =
      MIRROR_NODE_BASE_URLS[this.bitgo.getEnv() === 'prod' ? 'prod' : 'test'];
    try {
      return await getAccountBalanceFromMirrorNode(baseUrl, accountId);
    } catch (error) {
      throw new Error(
        'Failed to get account balance, error: ' + (error as Error).message
      );
    }
  };
}
