/* eslint-disable @typescript-eslint/no-namespace */
// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts

import type {
  BackupKeyRecoveryTransansaction,
  BitGoV1Unspent,
  CrossChainRecoverySigned,
  CrossChainRecoveryUnsigned,
  FormattedOfflineVaultTxInfo,
  RecoverFromWrongChainOptions,
  RecoverParams,
  V1SweepParams,
} from '@bitgo/abstract-utxo';
import { v1Sweep } from '@bitgo/abstract-utxo';
import type {
  ConsolidationRecoveryOptions as TrxConsolidationRecoveryOptions,
  ConsolidationRecoveryBatch as TrxConsolidationRecoveryBatch,
} from '@bitgo/sdk-coin-trx';
import type { Chain, Hardfork } from '@ethereumjs/common';
import { contextBridge, ipcRenderer } from 'electron';
import type { ObjectEncodingOptions } from 'node:fs';
import {
  AdaRecoveryConsolidationRecoveryBatch,
  AdaRecoveryConsolidationRecoveryOptions,
  BroadcastableSweepTransaction,
  BroadcastTransactionResult,
  BroadcastTransactionOptions,
  DotRecoverConsolidationRecoveryBatch,
  DotRecoveryConsolidationRecoveryOptions,
  RecoverWithPsbtParams,
  SignPsbtParams,
  SignPsbtResult,
  TaoRecoverConsolidationRecoveryBatch,
  TaoRecoveryConsolidationRecoveryOptions,
  SolRecoverConsolidationRecoveryBatch,
  SolRecoveryConsolidationRecoveryOptions,
  SuiRecoverConsolidationRecoveryBatch,
  SuiRecoveryConsolidationRecoveryOptions,
} from '../types';

import type * as EthLikeCommon from '@ethereumjs/common';
import { EvmCcrNonBitgoCoinConfigType } from '../../src/helpers/config';
import { MPCSweepRecoveryOptions } from '@bitgo/sdk-core';
import type {
  SafeDiscoveryRequest,
  SafeDiscoveryRow,
  SafeKeycardBoxes,
  SafeRecoverOneRequest,
  SafeRecoveryProgress,
  SafeRecoveryRequest,
  SafeRecoveryResult,
} from '../safe/safeRecovery';

type User = { username: string };

type V1Unspent = BitGoV1Unspent & {
  redeemScript: string;
  [key: string]: unknown;
};

type Commands = {
  broadcastTransaction(
    coin: string,
    options: BroadcastTransactionOptions
  ): Promise<Error | BroadcastTransactionResult>;
  createBroadcastableSweepTransaction(
    coin: string,
    parameters: MPCSweepRecoveryOptions
  ): Promise<Error | BroadcastableSweepTransaction>;
  unlock(otp: string);
  sweepV1(coin: string, parameters: V1SweepParams): ReturnType<typeof v1Sweep>;
  getV1Unspents(
    coin: string,
    walletId: string
  ): Promise<Error | { unspents: V1Unspent[] }>;
  recoverConsolidations(
    coin: string,
    params:
      | TrxConsolidationRecoveryOptions
      | AdaRecoveryConsolidationRecoveryOptions
      | DotRecoveryConsolidationRecoveryOptions
      | TaoRecoveryConsolidationRecoveryOptions
      | SolRecoveryConsolidationRecoveryOptions
      | SuiRecoveryConsolidationRecoveryOptions
  ): Promise<
    | Error
    | TrxConsolidationRecoveryBatch
    | AdaRecoveryConsolidationRecoveryBatch
    | DotRecoverConsolidationRecoveryBatch
    | TaoRecoverConsolidationRecoveryBatch
    | SolRecoverConsolidationRecoveryBatch
    | SuiRecoverConsolidationRecoveryBatch
  >;
  writeFile(
    file: string,
    data: string,
    options?: ObjectEncodingOptions
  ): Promise<void>;
  showMessageBox(
    options: Electron.MessageBoxOptions
  ): Promise<Electron.MessageBoxReturnValue>;
  showSaveDialog(
    options: Electron.SaveDialogOptions
  ): Promise<Electron.SaveDialogReturnValue>;
  showOpenDialog(
    options: Electron.OpenDialogOptions
  ): Promise<Electron.OpenDialogReturnValue>;
  recoverSafe(request: SafeRecoveryRequest): Promise<SafeRecoveryResult[]>;
  cancelSafeRecovery(): Promise<void>;
  discoverSafeWallets(
    request: SafeDiscoveryRequest
  ): Promise<SafeDiscoveryRow[]>;
  recoverSafeWallet(request: SafeRecoverOneRequest): Promise<unknown>;
  recoverNestedAta(
    coin: string,
    parameters: {
      userKey: string;
      backupKey: string;
      bitgoKey: string;
      walletPassphrase: string;
      recoveryDestination: string;
      nestedAtaAddress: string;
      ownerAtaAddress: string;
      tokenMintAddress: string;
      apiKey?: string;
      seed?: string;
    }
  ): Promise<{ txId?: string }>;
  recover(
    coin: string,
    parameters: RecoverParams & {
      rootAddress?: string;
      gasLimit?: number;
      gasPrice?: number;
      eip1559?: {
        maxFeePerGas: number;
        maxPriorityFeePerGas: number;
      };
      replayProtectionOptions?: {
        chain: 10001 | (typeof Chain)[keyof typeof Chain];
        hardfork: `${Hardfork}`;
      };
      walletContractAddress?: string;
      durableNonce?: {
        publicKey: string;
        secretKey: string;
      };
      tokenContractAddress?: string;
      startingScanIndex?: number;
      common?: EthLikeCommon.default;
      ethCommonParams?: EvmCcrNonBitgoCoinConfigType | undefined;
      fullnodeRpcUrl?: string;
    }
  ): Promise<BackupKeyRecoveryTransansaction | FormattedOfflineVaultTxInfo>;
  recoverWithPsbt(
    coin: string,
    params: RecoverWithPsbtParams
  ): Promise<{ txHex: string }>;
  signPsbt(coin: string, params: SignPsbtParams): Promise<SignPsbtResult>;
  wrongChainRecover(
    sourceCoin: string,
    destinationCoin: string,
    parameters: RecoverFromWrongChainOptions
  ): Promise<Error | CrossChainRecoverySigned | CrossChainRecoveryUnsigned>;
  setBitGoEnvironment(
    environment: 'prod' | 'test',
    coin?: string,
    apiKey?: string
  ): Promise<void>;
  login(username: string, password: string, otp: string): Promise<Error | User>;
  logout(): Promise<Error | undefined>;
};

type Queries = {
  deriveKeyWithSeed(
    coin: string,
    key: string,
    seed: string
  ): Promise<{
    key: string;
    derivationPath: string;
  }>;
  getVersion(): Promise<string>;
  deriveKeyByPath(key: string, id: string): Promise<string>;
  getChain(coin: string): Promise<string>;
  getUser(): Promise<Error | User>;
  isSdkAuthenticated(): Promise<boolean>;
  isSafeKeycard(boxes: SafeKeycardBoxes): Promise<boolean>;
};

type Events = {
  onSafeRecoveryProgress(
    callback: (progress: SafeRecoveryProgress) => void
  ): () => void;
};

const queries: Queries = {
  getVersion() {
    return ipcRenderer.invoke('getVersion');
  },
  deriveKeyWithSeed(coin, key, seed) {
    return ipcRenderer.invoke('deriveKeyWithSeed', coin, key, seed);
  },
  deriveKeyByPath(key, id) {
    return ipcRenderer.invoke('deriveKeyByPath', key, id);
  },
  getChain(coin) {
    return ipcRenderer.invoke('getChain', coin);
  },
  getUser() {
    return ipcRenderer.invoke('getUser');
  },
  isSdkAuthenticated() {
    return ipcRenderer.invoke('isSdkAuthenticated');
  },
  isSafeKeycard(boxes) {
    return ipcRenderer.invoke('isSafeKeycard', boxes);
  },
};

const commands: Commands = {
  broadcastTransaction(coin: string, options: BroadcastTransactionOptions) {
    return ipcRenderer.invoke('broadcastTransaction', coin, options);
  },
  createBroadcastableSweepTransaction(
    coin,
    parameters
  ): Promise<Error | BroadcastableSweepTransaction> {
    return ipcRenderer.invoke(
      'createBroadcastableSweepTransaction',
      coin,
      parameters
    );
  },
  unlock(otp: string) {
    return ipcRenderer.invoke('unlock', otp);
  },
  sweepV1(coin, parameters) {
    return ipcRenderer.invoke('sweepV1', coin, parameters);
  },
  getV1Unspents(coin, walletId) {
    return ipcRenderer.invoke('getV1Unspents', coin, walletId);
  },
  recoverConsolidations(
    coin: string,
    params:
      | TrxConsolidationRecoveryOptions
      | AdaRecoveryConsolidationRecoveryOptions
      | DotRecoveryConsolidationRecoveryOptions
      | TaoRecoveryConsolidationRecoveryOptions
      | SolRecoveryConsolidationRecoveryOptions
      | SuiRecoveryConsolidationRecoveryOptions
  ): Promise<
    | Error
    | TrxConsolidationRecoveryBatch
    | AdaRecoveryConsolidationRecoveryBatch
    | DotRecoverConsolidationRecoveryBatch
    | TaoRecoverConsolidationRecoveryBatch
    | SolRecoverConsolidationRecoveryBatch
    | SuiRecoverConsolidationRecoveryBatch
  > {
    return ipcRenderer.invoke('recoverConsolidations', coin, params);
  },
  writeFile(file, data, options) {
    return ipcRenderer.invoke('writeFile', file, data, options);
  },
  showMessageBox(options) {
    return ipcRenderer.invoke('showMessageBox', options);
  },
  showSaveDialog(options) {
    return ipcRenderer.invoke('showSaveDialog', options);
  },
  showOpenDialog(options) {
    return ipcRenderer.invoke('showOpenDialog', options);
  },
  recoverSafe(request) {
    return ipcRenderer.invoke('recoverSafe', request);
  },
  cancelSafeRecovery() {
    return ipcRenderer.invoke('cancelSafeRecovery');
  },
  discoverSafeWallets(request) {
    return ipcRenderer.invoke('discoverSafeWallets', request);
  },
  recoverSafeWallet(request) {
    return ipcRenderer.invoke('recoverSafeWallet', request);
  },
  recoverNestedAta(coin, parameters) {
    return ipcRenderer.invoke('recoverNestedAta', coin, parameters);
  },
  recover(coin, parameters) {
    return ipcRenderer.invoke('recover', coin, parameters);
  },
  recoverWithPsbt(coin, params) {
    return ipcRenderer.invoke('recoverWithPsbt', coin, params);
  },
  signPsbt(coin, params) {
    return ipcRenderer.invoke('signPsbt', coin, params);
  },
  wrongChainRecover(sourceCoin, destinationCoin, parameters) {
    return ipcRenderer.invoke(
      'wrongChainRecover',
      sourceCoin,
      destinationCoin,
      parameters
    );
  },
  setBitGoEnvironment(environment, coin, apiKey) {
    return ipcRenderer.invoke('setBitGoEnvironment', environment, coin, apiKey);
  },
  login(username, password, otp) {
    return ipcRenderer.invoke('login', username, password, otp);
  },
  logout() {
    return ipcRenderer.invoke('logout');
  },
};

contextBridge.exposeInMainWorld('commands', commands);
contextBridge.exposeInMainWorld('queries', queries);

// Main-to-renderer pushes are not invoke channels, so they are not in `Commands`.
const events: Events = {
  onSafeRecoveryProgress(callback) {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: SafeRecoveryProgress
    ) => callback(progress);
    ipcRenderer.on('safeRecoveryProgress', listener);
    return () => {
      ipcRenderer.removeListener('safeRecoveryProgress', listener);
    };
  },
};
contextBridge.exposeInMainWorld('events', events);

// This is needed due to collisions of Electron.Parameters in the Electron namespace
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TParameters<T extends (...args: any) => any> = Parameters<T>;

declare global {
  namespace Electron {
    export interface IpcRenderer {
      invoke<TChannel extends keyof Commands>(
        channel: TChannel,
        ...args: TParameters<Commands[TChannel]>
      ): ReturnType<Commands[TChannel]>;
      invoke<TChannel extends keyof Queries>(
        channel: TChannel,
        ...args: TParameters<Queries[TChannel]>
      ): ReturnType<Queries[TChannel]>;
    }
    export interface IpcMain {
      handle<TChannel extends keyof Commands>(
        channel: TChannel,
        listener: (
          event: IpcMainInvokeEvent,
          ...args: TParameters<Commands[TChannel]>
        ) => ReturnType<Commands[TChannel]>
      ): void;
      handle<TChannel extends keyof Queries>(
        channel: TChannel,
        listener: (
          event: IpcMainInvokeEvent,
          ...args: TParameters<Queries[TChannel]>
        ) => ReturnType<Queries[TChannel]>
      ): void;
    }
  }
  interface Window {
    queries: Queries;
    events: Events;
    commands: Commands;
  }
}
