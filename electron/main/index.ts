import {
  TrxConsolidationRecoveryOptions,
  RecoverWithPsbtParams,
  SignPsbtParams,
} from '../types';
import {
  isUtxoCoin,
  isXprv,
  psbtToHex,
  signPsbt,
  signPsbtWithBothKeys,
} from '../utxo/psbt';
import * as utxoRecovery from '../utxo';
import type { RecoveryCoin } from '../recoveryCoin';
import {
  discoverSafeWallets,
  isSafeKeycard,
  recoverSafe,
  recoverSafeWallet,
} from '../safe/recoverSafe';
import {
  parseSafeDiscoveryRequest,
  parseSafeKeycardBoxes,
  parseSafeRecoverOneRequest,
  parseSafeRecoveryRequest,
} from '../safe/safeRecovery';
import type { SafeRecoveryProgress } from '../safe/safeRecovery';
import EthereumCommon from '@ethereumjs/common';

// Relax TLS certificate verification only in unpackaged dev builds and only
// with an explicit opt-in (WCI-2168). Never gate this on NODE_ENV: packaged
// Electron apps do not receive NODE_ENV at runtime, so a `!== 'production'`
// check is always true in shipped builds and silently disabled certificate
// verification for all main-process traffic.
if (!app.isPackaged && process.env.WRW_INSECURE_TLS === '1') {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

process.env.DIST_ELECTRON = join(__dirname, '../..');
process.env.DIST = join(process.env.DIST_ELECTRON, '../dist');
process.env.PUBLIC = app.isPackaged
  ? process.env.DIST
  : join(process.env.DIST_ELECTRON, '../public');

/* eslint-disable @typescript-eslint/unbound-method */
import { Atom, Tatom } from '@bitgo/sdk-coin-atom';
import { Asi, Tasi } from '@bitgo/sdk-coin-asi';
import { Arbeth, Tarbeth, ArbethToken } from '@bitgo/sdk-coin-arbeth';
import { Bld, Tbld } from '@bitgo/sdk-coin-bld';
import { Coreum, Tcoreum } from '@bitgo/sdk-coin-coreum';
import { Coredao, Tcoredao } from '@bitgo/sdk-coin-coredao';
import { CosmosSharedCoin } from '@bitgo/sdk-coin-cosmos';
import { Cronos, Tcronos } from '@bitgo/sdk-coin-cronos';
import { Hash, Thash } from '@bitgo/sdk-coin-hash';
import { Injective, Tinjective } from '@bitgo/sdk-coin-injective';
import { Initia, Tinitia } from '@bitgo/sdk-coin-initia';
import { Sei, Tsei } from '@bitgo/sdk-coin-sei';
import { Tia, Ttia } from '@bitgo/sdk-coin-tia';
import { AbstractUtxoCoin } from '@bitgo/abstract-utxo';
import { BitGoAPI } from '@bitgo/sdk-api';
import { Ada, Tada } from '@bitgo/sdk-coin-ada';
import { AvaxC, TavaxC, AvaxCToken } from '@bitgo/sdk-coin-avaxc';
import { Bch } from '@bitgo/sdk-coin-bch';
import { Bcha } from '@bitgo/sdk-coin-bcha';
import { Bsv } from '@bitgo/sdk-coin-bsv';
import { Btc, Tbtc } from '@bitgo/sdk-coin-btc';
import { Btg } from '@bitgo/sdk-coin-btg';
import { Dash } from '@bitgo/sdk-coin-dash';
import { Doge, Tdoge } from '@bitgo/sdk-coin-doge';
import { Dot, Tdot } from '@bitgo/sdk-coin-dot';
import { Eos, Teos } from '@bitgo/sdk-coin-eos';
import {
  AbstractEthLikeNewCoins,
  Erc20Token,
  Erc7984Token,
  Eth,
  Hteth,
} from '@bitgo/sdk-coin-eth';
import { Ethw } from '@bitgo/sdk-coin-ethw';
import { Etc, Tetc } from '@bitgo/sdk-coin-etc';
import { Flr, Tflr } from '@bitgo/sdk-coin-flr';
import { Ltc } from '@bitgo/sdk-coin-ltc';
import { Near, TNear, Nep141Token } from '@bitgo/sdk-coin-near';
import { Oas, Toas } from '@bitgo/sdk-coin-oas';
import { Opeth, Topeth, OpethToken } from '@bitgo/sdk-coin-opeth';
import { Osmo, Tosmo } from '@bitgo/sdk-coin-osmo';
import { Pearl, Tpearl } from '@bitgo/sdk-coin-pearl';
import { Polygon, Tpolygon, PolygonToken } from '@bitgo/sdk-coin-polygon';
import { Rune, Trune } from '@bitgo/sdk-coin-rune';
import { Baby, Tbaby } from '@bitgo/sdk-coin-baby';
import { Sol, Tsol, SolToken } from '@bitgo/sdk-coin-sol';
import { Sgb, Tsgb } from '@bitgo/sdk-coin-sgb';
import { Trx, Ttrx, TrxToken } from '@bitgo/sdk-coin-trx';
import { Txlm, Xlm } from '@bitgo/sdk-coin-xlm';
import { Txrp, Xrp, XrpToken } from '@bitgo/sdk-coin-xrp';
import { Zec } from '@bitgo/sdk-coin-zec';
import { Zeta, Tzeta } from '@bitgo/sdk-coin-zeta';
import { Bsc, Tbsc } from '@bitgo/sdk-coin-bsc';
import { BaseCoin } from '@bitgo/sdk-core';
import assert from 'assert';
import BIP32Factory from 'bip32';
import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron';
import fs from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'path';
import * as ecc from 'tiny-secp256k1';
import { Hbar, Thbar, HbarToken } from '@bitgo/sdk-coin-hbar';
import { Algo, Talgo } from '@bitgo/sdk-coin-algo';
import { EthLikeCoin, TethLikeCoin } from '@bitgo/sdk-coin-ethlike';
import { Sui, Tsui } from '@bitgo/sdk-coin-sui';
import { loadWebAssembly } from '@bitgo/sdk-opensslbytes';
import { Xdc, Txdc } from '@bitgo/sdk-coin-xdc';
import { Wemix, Twemix } from '@bitgo/sdk-coin-wemix';
import { Tao, Ttao } from '@bitgo/sdk-coin-tao';
import { Icp, Ticp } from '@bitgo/sdk-coin-icp';
import { Iota } from '@bitgo/sdk-coin-iota';
import { Stx, Tstx, Sip10Token } from '@bitgo/sdk-coin-stx';
import { Soneium, Tsoneium } from '@bitgo/sdk-coin-soneium';
import { Polyx, Tpolyx } from '@bitgo/sdk-coin-polyx';
import { Vet, Tvet, VetToken } from '@bitgo/sdk-coin-vet';
import { registerAll as EVMCoinRegisterAll } from '@bitgo/sdk-coin-evm';
import { CoinFeature, coins } from '@bitgo/statics';
import { Xtz, Txtz } from '@bitgo/sdk-coin-xtz';
import { Ton, Tton, JettonToken } from '@bitgo/sdk-coin-ton';
import { Tempo, Tip20Token } from '@bitgo/sdk-coin-tempo';

import { installMirrorNodeAccountBalance } from '../hbarMirrorBalance';

const bip32 = BIP32Factory(ecc);

// Set application name for Windows 10+ notifications
if (process.platform === 'win32') app.setAppUserModelId(app.getName());

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let win: BrowserWindow | null = null;
// Here, you can also use other preload
const preload = join(__dirname, '../preload/index.js');
const url = String(process.env.VITE_DEV_SERVER_URL);
const indexHtml = join(process.env.DIST, 'index.html');

let sdk = new BitGoAPI({
  env: 'test',
});

let safeRecoveryAbort: AbortController | undefined;

// One Safe scan or sweep at a time; `cancelSafeRecovery` stops either.
async function runSafe<T>(
  run: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  if (safeRecoveryAbort) {
    throw new Error('A Safe recovery is already running');
  }
  const abort = new AbortController();
  safeRecoveryAbort = abort;
  try {
    return await run(abort.signal);
  } finally {
    safeRecoveryAbort = undefined;
  }
}

function sendSafeProgress(
  sender: Electron.WebContents,
  progress: SafeRecoveryProgress
) {
  // Sending to a closed window throws and would end the run.
  if (!sender.isDestroyed()) {
    sender.send('safeRecoveryProgress', progress);
  }
}

// Directories each window picked in the open dialog; the Safe engine may only
// write into these, since the renderer is untrusted (WCI-2170).
const approvedOutputDirs = new WeakMap<Electron.WebContents, Set<string>>();

sdk.register('btc', Btc.createInstance);
sdk.register('tbtc', Tbtc.createInstance);
sdk.register('eth', Eth.createInstance);
sdk.register('hteth', Hteth.createInstance);
sdk.register('ethw', Ethw.createInstance);
sdk.register('etc', Etc.createInstance);
sdk.register('tetc', Tetc.createInstance);
sdk.register('eos', Eos.createInstance);
sdk.register('teos', Teos.createInstance);
sdk.register('xlm', Xlm.createInstance);
sdk.register('txlm', Txlm.createInstance);
sdk.register('xrp', Xrp.createInstance);
sdk.register('txrp', Txrp.createInstance);
sdk.register('bch', Bch.createInstance);
sdk.register('ltc', Ltc.createInstance);
sdk.register('btg', Btg.createInstance);
sdk.register('dash', Dash.createInstance);
sdk.register('zec', Zec.createInstance);
sdk.register('bcha', Bcha.createInstance);
sdk.register('bsv', Bsv.createInstance);
sdk.register('trx', Trx.createInstance);
sdk.register('ttrx', Ttrx.createInstance);
sdk.register('avaxc', AvaxC.createInstance);
sdk.register('tavaxc', TavaxC.createInstance);
sdk.register('arbeth', Arbeth.createInstance);
sdk.register('tarbeth', Tarbeth.createInstance);
sdk.register('opeth', Opeth.createInstance);
sdk.register('topeth', Topeth.createInstance);
sdk.register('near', Near.createInstance);
sdk.register('tnear', TNear.createInstance);
sdk.register('dot', Dot.createInstance);
sdk.register('tdot', Tdot.createInstance);
sdk.register('tao', Tao.createInstance);
sdk.register('ttao', Ttao.createInstance);
sdk.register('sol', Sol.createInstance);
sdk.register('tsol', Tsol.createInstance);
sdk.register('polygon', Polygon.createInstance);
sdk.register('tpolygon', Tpolygon.createInstance);
sdk.register('bsc', Bsc.createInstance);
sdk.register('tbsc', Tbsc.createInstance);
sdk.register('doge', Doge.createInstance);
sdk.register('tdoge', Tdoge.createInstance);
sdk.register('ada', Ada.createInstance);
sdk.register('tada', Tada.createInstance);
sdk.register('atom', Atom.createInstance);
sdk.register('tatom', Tatom.createInstance);
sdk.register('asi', Asi.createInstance);
sdk.register('tasi', Tasi.createInstance);
sdk.register('osmo', Osmo.createInstance);
sdk.register('tosmo', Tosmo.createInstance);
sdk.register('pearl', Pearl.createInstance);
sdk.register('tpearl', Tpearl.createInstance);
sdk.register('tia', Tia.createInstance);
sdk.register('ttia', Ttia.createInstance);
sdk.register('injective', Injective.createInstance);
sdk.register('tinjective', Tinjective.createInstance);
sdk.register('initia', Initia.createInstance);
sdk.register('tinitia', Tinitia.createInstance);
sdk.register('bld', Bld.createInstance);
sdk.register('tbld', Tbld.createInstance);
sdk.register('hash', Hash.createInstance);
sdk.register('thash', Thash.createInstance);
sdk.register('sei', Sei.createInstance);
sdk.register('tsei', Tsei.createInstance);
sdk.register('zeta', Zeta.createInstance);
sdk.register('tzeta', Tzeta.createInstance);
sdk.register('coreum', Coreum.createInstance);
sdk.register('tcoreum', Tcoreum.createInstance);
sdk.register('cronos', Cronos.createInstance);
sdk.register('tcronos', Tcronos.createInstance);
sdk.register('mantra', CosmosSharedCoin.createInstance);
sdk.register('tmantra', CosmosSharedCoin.createInstance);
sdk.register('kavacosmos', CosmosSharedCoin.createInstance);
sdk.register('tkavacosmos', CosmosSharedCoin.createInstance);
sdk.register('dydxcosmos', CosmosSharedCoin.createInstance);
sdk.register('tdydxcosmos', CosmosSharedCoin.createInstance);
// CSHLD-2574: Hedera consensus nodes removed AccountBalanceQuery in v0.77,
// so HBAR recovery balances are read from the mirror node instead.
installMirrorNodeAccountBalance();
sdk.register('hbar', Hbar.createInstance);
sdk.register('thbar', Thbar.createInstance);
sdk.register('algo', Algo.createInstance);
sdk.register('talgo', Talgo.createInstance);
sdk.register('baseeth', EthLikeCoin.createInstance);
sdk.register('tbaseeth', TethLikeCoin.createInstance);
sdk.register('sui', Sui.createInstance);
sdk.register('tsui', Tsui.createInstance);
sdk.register('thorchain:rune', Rune.createInstance);
sdk.register('tthorchain:rune', Trune.createInstance);
sdk.register('baby', Baby.createInstance);
sdk.register('tbaby', Tbaby.createInstance);
sdk.register('coredao', Coredao.createInstance);
sdk.register('tcoredao', Tcoredao.createInstance);
sdk.register('oas', Oas.createInstance);
sdk.register('toas', Toas.createInstance);
sdk.register('flr', Flr.createInstance);
sdk.register('tflr', Tflr.createInstance);
sdk.register('sgb', Sgb.createInstance);
sdk.register('tsgb', Tsgb.createInstance);
sdk.register('xdc', Xdc.createInstance);
sdk.register('txdc', Txdc.createInstance);
sdk.register('wemix', Wemix.createInstance);
sdk.register('twemix', Twemix.createInstance);
sdk.register('icp', Icp.createInstance);
sdk.register('ticp', Ticp.createInstance);
sdk.register('iota', Iota.createInstance);
sdk.register('tiota', Iota.createInstance);
sdk.register('vet', Vet.createInstance);
sdk.register('tvet', Tvet.createInstance);
sdk.register('stx', Stx.createInstance);
sdk.register('tstx', Tstx.createInstance);
sdk.register('soneium', Soneium.createInstance);
sdk.register('tsoneium', Tsoneium.createInstance);
sdk.register('polyx', Polyx.createInstance);
sdk.register('tpolyx', Tpolyx.createInstance);
sdk.register('xtz', Xtz.createInstance);
sdk.register('txtz', Txtz.createInstance);
sdk.register('ton', Ton.createInstance);
sdk.register('tton', Tton.createInstance);
sdk.register('tempo', Tempo.createInstance);
sdk.register('ttempo', Tempo.createInstance);
EVMCoinRegisterAll(sdk);

Erc20Token.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
Erc7984Token.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
AvaxCToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
ArbethToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
OpethToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
PolygonToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
SolToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
TrxToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
XrpToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
HbarToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
Sip10Token.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
Nep141Token.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
VetToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
JettonToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});
Tip20Token.createTokenConstructors().forEach(({ name, coinConstructor }) => {
  sdk.register(name, coinConstructor);
});

function handleSdkError(e: unknown): string {
  if (typeof e === 'string' && e !== null) {
    return e;
  } else if (
    typeof e === 'object' &&
    e !== null &&
    'message' in e &&
    typeof e.message === 'string'
  ) {
    return e.message;
  }
  return 'unknown sdk error';
}

function isAbstractUtxoCoin(coin: BaseCoin): coin is AbstractUtxoCoin {
  return coin instanceof AbstractUtxoCoin;
}

function assertsIsAbstractUtxoCoin(
  coin: BaseCoin
): asserts coin is AbstractUtxoCoin {
  assert(
    isAbstractUtxoCoin(coin),
    new Error(`coin ${coin.getChain()} is not an instance of AbstractUtxoCoin`)
  );
}

/**
 * Resolve a coin name to a unified RecoveryCoin.  Non-SDK UTXO coins (e.g.
 * ECX) are handled by their strategy module; SDK coins are wrapped so
 * the IPC handlers can call recover/broadcast/deriveKeyWithSeed/getChain
 * uniformly without branching on coin type.
 */
function getRecoveryCoin(coinName: string): RecoveryCoin {
  if (utxoRecovery.isNonSdkUtxoCoin(coinName)) {
    return utxoRecovery.getNonSdkUtxoCoin(sdk, coinName);
  }
  const baseCoin = sdk.coin(coinName);
  return {
    deriveKeyWithSeed: (key, seed) => baseCoin.deriveKeyWithSeed({ key, seed }),
    getChain: () => baseCoin.getChain(),
    async recover(parameters) {
      const params = parameters as {
        ethCommonParams?: Partial<Record<string, unknown>>;
        common?: unknown;
        [key: string]: unknown;
      };
      if (params.ethCommonParams) {
        params.common = EthereumCommon.custom(params.ethCommonParams);
      }
      const openSSLBytes = loadWebAssembly().buffer;
      return await (baseCoin as AbstractEthLikeNewCoins).recover(
        { ...params, openSSLBytes },
        openSSLBytes
      );
    },
    async broadcast(parameters) {
      return await baseCoin.broadcastTransaction(parameters);
    },
  };
}

async function createWindow() {
  win = new BrowserWindow({
    title: 'Wallet Recovery Wizard',
    icon: join(process.env.PUBLIC, 'icon-256x256.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    // electron-vite-vue#298
    await win.loadURL(url);
    // Open devTool if the app is not packaged
    // win.webContents.openDevTools();
  } else {
    await win.loadFile(indexHtml);
  }
  // Test actively push message to the Electron-Renderer
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', new Date().toLocaleString());
  });

  // Make all links open with the browser, not with the application
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // commands
  ipcMain.handle('login', async (event, username, password, otp) => {
    try {
      const res = (await sdk.authenticate({
        username,
        password,
        otp,
      })) as Error | { user: { username: string } };
      if (res instanceof Error) {
        return res;
      }
      return res.user as Error | { username: string };
    } catch (e: unknown) {
      return new Error(handleSdkError(e));
    }
  });

  ipcMain.handle('logout', async event => {
    try {
      await sdk.logout();
      return undefined;
    } catch (e: unknown) {
      return new Error(handleSdkError(e));
    }
  });

  ipcMain.handle(
    'setBitGoEnvironment',
    async (event, environment, coin, apiKey) => {
      if (
        coins.has(coin) &&
        coins.get(coin).features.includes(CoinFeature.SHARED_EVM_SDK)
      ) {
        sdk = new BitGoAPI({
          env: environment,
          evm: { [coin]: { apiToken: apiKey } },
        });
        return await Promise.resolve();
      }

      switch (coin) {
        case 'eth':
        case 'hteth':
        case 'ethw':
        case 'erc20':
        case 'hterc20':
        case 'erc7984':
        case 'hterc7984':
          sdk = new BitGoAPI({ env: environment, etherscanApiToken: apiKey });
          break;
        case 'avaxc':
        case 'tavaxc':
          sdk = new BitGoAPI({ env: environment });
          break;
        case 'arbeth':
        case 'tarbeth':
        case 'arbethToken':
        case 'tarbethToken':
          sdk = new BitGoAPI({ env: environment, arbiscanApiToken: apiKey });
          break;
        case 'coredao':
        case 'tcoredao':
          sdk = new BitGoAPI({
            env: environment,
            coredaoExplorerApiToken: apiKey,
          });
          break;
        case 'oas':
        case 'toas':
          sdk = new BitGoAPI({ env: environment, oasExplorerApiToken: apiKey });
          break;
        case 'opeth':
        case 'topeth':
        case 'opethToken':
        case 'topethToken':
          sdk = new BitGoAPI({
            env: environment,
            optimisticEtherscanApiToken: apiKey,
          });
          break;
        case 'polygon':
        case 'tpolygon':
        case 'polygonToken':
        case 'tpolygonToken':
          sdk = new BitGoAPI({ env: environment, polygonscanApiToken: apiKey });
          break;
        case 'bsc':
        case 'tbsc':
          sdk = new BitGoAPI({ env: environment, bscscanApiToken: apiKey });
        case 'flr':
        case 'tflr':
          sdk = new BitGoAPI({ env: environment, flrExplorerApiToken: apiKey });
        case 'sgb':
        case 'tsgb':
          sdk = new BitGoAPI({ env: environment, sgbExplorerApiToken: apiKey });
        case 'xdc':
        case 'txdc':
          sdk = new BitGoAPI({ env: environment, xdcExplorerApiToken: apiKey });
        case 'wemix':
        case 'twemix':
          sdk = new BitGoAPI({
            env: environment,
            wemixExplorerApiToken: apiKey,
          });
        case 'baseeth':
        case 'tbaseeth':
          sdk = new BitGoAPI({ env: environment, baseethApiToken: apiKey });
        case 'soneium':
        case 'tsoneium':
          sdk = new BitGoAPI({
            env: environment,
            soneiumExplorerApiToken: apiKey,
          });
          break;
        default:
          sdk = new BitGoAPI({ env: environment });
      }
      return await Promise.resolve();
    }
  );

  ipcMain.handle('recover', async (event, coin, parameters) => {
    return getRecoveryCoin(coin).recover(parameters);
  });

  ipcMain.handle('recoverSafe', async (event, params) => {
    const req = parseSafeRecoveryRequest(params);
    if (!approvedOutputDirs.get(event.sender)?.has(resolve(req.output.dir))) {
      throw new Error(
        'recoverSafe rejected: output directory was not chosen via the open dialog'
      );
    }
    return await runSafe(signal =>
      recoverSafe(sdk, getRecoveryCoin(req.recoverCoin), req, {
        writeFile: (file, data) => fs.writeFile(file, data, 'utf-8'),
        onProgress: progress => sendSafeProgress(event.sender, progress),
        signal,
      })
    );
  });

  ipcMain.handle('cancelSafeRecovery', () => {
    safeRecoveryAbort?.abort();
    return Promise.resolve();
  });

  ipcMain.handle('discoverSafeWallets', async (event, params) => {
    const req = parseSafeDiscoveryRequest(params);
    return await runSafe(signal =>
      discoverSafeWallets(sdk, getRecoveryCoin(req.recoverCoin), req, {
        onProgress: progress => sendSafeProgress(event.sender, progress),
        signal,
      })
    );
  });

  ipcMain.handle('recoverSafeWallet', async (event, params) => {
    const req = parseSafeRecoverOneRequest(params);
    return await recoverSafeWallet(sdk, getRecoveryCoin(req.recoverCoin), req);
  });

  ipcMain.handle('isSafeKeycard', (event, boxes) =>
    Promise.resolve(isSafeKeycard(parseSafeKeycardBoxes(boxes)))
  );

  ipcMain.handle('recoverNestedAta', async (event, coin, parameters) => {
    const baseCoin = sdk.coin(coin) as Sol;
    const openSSLBytes = loadWebAssembly().buffer;
    return await baseCoin.recoverNestedAta({ ...parameters, openSSLBytes });
  });

  ipcMain.handle('broadcastTransaction', async (event, coin, parameters) => {
    return getRecoveryCoin(coin).broadcast(parameters);
  });

  ipcMain.handle('recoverConsolidations', async (event, coin, params) => {
    try {
      switch (coin) {
        case 'ada':
        case 'tada':
        case 'dot':
        case 'tdot':
        case 'tao':
        case 'ttao':
        case 'sui':
        case 'tsui': {
          const mpcCoin = sdk.coin(coin) as
            | Ada
            | Tada
            | Dot
            | Tdot
            | Tao
            | Ttao;
          return await mpcCoin.recoverConsolidations(params);
        }
        case 'sol':
        case 'tsol': {
          if (
            !('durableNonces' in params) ||
            params.durableNonces.publicKeys === undefined ||
            !params.durableNonces.publicKeys.length ||
            params.durableNonces.secretKey === undefined ||
            params.durableNonces.secretKey === ''
          ) {
            throw new Error(
              'Missing Durable Nonces for Solana Recovery Consolidation'
            );
          }
          const mpcCoin = sdk.coin(coin) as Sol | Tsol;
          return await mpcCoin.recoverConsolidations(params);
        }
        case 'trx':
        case 'ttrx': {
          // Batch Consolidations only implemented for Tron for now so have
          // to reference Trx Coin directly instead of Basecoin;
          const trxCoin = sdk.coin(coin) as Trx | Ttrx;
          return await trxCoin.recoverConsolidations(
            params as TrxConsolidationRecoveryOptions
          );
        }
        default:
          throw new Error(
            `Coin: ${coin} does not support consolidation recovery`
          );
      }
    } catch (e) {
      return new Error(handleSdkError(e));
    }
  });

  ipcMain.handle(
    'wrongChainRecover',
    async (event, sourceCoin, destinationCoin, parameters) => {
      try {
        const sourceBaseCoin = sdk.coin(sourceCoin);
        const destinationBaseCoin = sdk.coin(destinationCoin);
        assertsIsAbstractUtxoCoin(sourceBaseCoin);
        assertsIsAbstractUtxoCoin(destinationBaseCoin);
        parameters.recoveryCoin = destinationBaseCoin;
        return await sourceBaseCoin.recoverFromWrongChain(parameters);
      } catch (e) {
        return new Error(handleSdkError(e));
      }
    }
  );

  ipcMain.handle('showMessageBox', async (event, options) => {
    return await dialog.showMessageBox(options);
  });

  // WCI-2170: the renderer is untrusted. A write is only permitted to a path
  // this window issued from a save dialog, consumed once, with options fixed
  // by the main process (encoding is the only knob the app ever uses).
  const approvedSavePaths = new WeakMap<Electron.WebContents, Set<string>>();

  ipcMain.handle('showSaveDialog', async (event, options) => {
    const result = await dialog.showSaveDialog(options);
    if (!result.canceled && result.filePath) {
      const paths = approvedSavePaths.get(event.sender) ?? new Set();
      paths.add(resolve(result.filePath));
      approvedSavePaths.set(event.sender, paths);
    }
    return result;
  });

  ipcMain.handle('showOpenDialog', async (event, options) => {
    const result = await dialog.showOpenDialog({
      ...options,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (!result.canceled) {
      const dirs = approvedOutputDirs.get(event.sender) ?? new Set();
      result.filePaths.forEach(dir => dirs.add(resolve(dir)));
      approvedOutputDirs.set(event.sender, dirs);
    }
    return result;
  });

  ipcMain.handle('writeFile', async (event, file, data) => {
    if (typeof file !== 'string' || !isAbsolute(file)) {
      throw new Error(
        'writeFile rejected: an absolute path string is required'
      );
    }
    const paths = approvedSavePaths.get(event.sender);
    if (!paths?.has(resolve(file))) {
      throw new Error(
        'writeFile rejected: path was not approved via the save dialog'
      );
    }
    const res = await fs.writeFile(file, data, { encoding: 'utf-8' });
    paths.delete(resolve(file));
    return res;
  });

  // queries

  ipcMain.handle('getVersion', () => {
    return app.getVersion();
  });

  ipcMain.handle('deriveKeyWithSeed', (event, coin, key, seed) => {
    return getRecoveryCoin(coin).deriveKeyWithSeed(key, seed);
  });

  ipcMain.handle('deriveKeyByPath', (event, key, id) => {
    const node = bip32.fromBase58(key);
    const derivedNode = node.derivePath(id);
    return derivedNode.toBase58();
  });

  ipcMain.handle('getChain', (event, coin) => {
    return getRecoveryCoin(coin).getChain();
  });

  ipcMain.handle('getUser', () => {
    try {
      return sdk.me();
    } catch (e: unknown) {
      return new Error(handleSdkError(e));
    }
  });

  ipcMain.handle('isSdkAuthenticated', async event => {
    const sdkJson = sdk.toJSON();
    return Promise.resolve(sdkJson.user || sdkJson.token);
  });

  ipcMain.handle(
    'createBroadcastableSweepTransaction',
    async (event, coin, parameters) => {
      const coinInstance = sdk.coin(coin) as BaseCoin;
      return coinInstance.createBroadcastableSweepTransaction(parameters);
    }
  );

  ipcMain.handle('unlock', async (event, otp) => {
    const response = await sdk.unlock({ otp });
    return response;
  });

  ipcMain.handle('sweepV1', async (event, coin, parameters) => {
    switch (coin) {
      case 'btc':
      case 'tbtc': {
        const coinInstance = sdk.coin(coin) as AbstractUtxoCoin;
        return await coinInstance.sweepV1(parameters);
      }
      default:
        return new Error(`Coin: ${coin} does not support v1 wallets sweep`);
    }
  });

  ipcMain.handle(
    'getV1Unspents',
    async (event, coin: string, walletId: string) => {
      if (!walletId) {
        return new Error('walletId is required');
      }
      switch (coin) {
        case 'btc':
        case 'tbtc': {
          try {
            const v1Wallet = (await sdk.wallets().get({ id: walletId })) as {
              unspents(params: { minConfirms: number }): Promise<unknown[]>;
            };
            const unspents = await v1Wallet.unspents({ minConfirms: 1 });
            return { unspents };
          } catch (e: unknown) {
            return new Error(handleSdkError(e));
          }
        }
        default:
          return new Error(`Coin: ${coin} does not support v1 wallets`);
      }
    }
  );

  ipcMain.handle(
    'recoverWithPsbt',
    async (event, coin: string, params: RecoverWithPsbtParams) => {
      if (!isUtxoCoin(coin)) throw new Error(`Unsupported coin: ${coin}`);
      if (params.krsProvider)
        throw new Error('KRS is not supported in PSBT recovery mode');

      const baseCoin = sdk.coin(coin) as AbstractUtxoCoin;

      const userXprv = isXprv(params.userKey)
        ? params.userKey
        : await sdk.decrypt({
            password: params.walletPassphrase,
            input: params.userKey,
          });

      const backupXprv = isXprv(params.backupKey)
        ? params.backupKey
        : await sdk.decrypt({
            password: params.walletPassphrase,
            input: params.backupKey,
          });

      const psbtHex = psbtToHex(params.psbt);
      return signPsbtWithBothKeys(
        baseCoin,
        psbtHex,
        userXprv,
        backupXprv,
        params.bitgoKey
      );
    }
  );

  ipcMain.handle(
    'signPsbt',
    async (_event, coin: string, params: SignPsbtParams) => {
      if (!isUtxoCoin(coin)) throw new Error(`Unsupported coin: ${coin}`);
      const baseCoin = sdk.coin(coin) as AbstractUtxoCoin;
      const userXprv = isXprv(params.userKey)
        ? params.userKey
        : await sdk.decrypt({
            password: params.walletPassphrase,
            input: params.userKey,
          });
      const psbtHex = psbtToHex(params.psbt);
      const halfSignedHex = signPsbt(
        baseCoin,
        psbtHex,
        userXprv,
        params.recipientAddress,
        params.feeRateSatVB
      );
      return { halfSignedPsbt: halfSignedHex, coin };
    }
  );
}

void app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  win = null;
  if (process.platform !== 'darwin') app.quit();
});

app.on('second-instance', () => {
  if (win) {
    // Focus on the main window if the user tried to open another
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.on('activate', () => {
  const allWindows = BrowserWindow.getAllWindows();
  if (allWindows.length) {
    allWindows[0].focus();
  } else {
    void createWindow();
  }
});
