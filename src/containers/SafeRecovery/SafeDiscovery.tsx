import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Button, Icon, Notice } from '~/components';
import { useAlertBanner, useSafeRecoverySession } from '~/contexts';
import {
  assert,
  getTxHex,
  ipcErrorMessage,
  isRecoveryTransaction,
  safeEnv,
} from '~/helpers';
import type { BitgoEnv } from '~/helpers';
import type { SafeDiscoveryRow, SafeWalletRequest } from '~/preload';
import { useSafeDiscovery } from './useSafeDiscovery';

function bigintToString(_: string, value: unknown): unknown {
  return typeof value === 'bigint' ? String(value) : value;
}

type SafeDiscoveryScreenProps = {
  env: BitgoEnv;
  coin: string;
  session: SafeWalletRequest;
};

function SafeDiscoveryScreen({ env, coin, session }: SafeDiscoveryScreenProps) {
  const navigate = useNavigate();
  const [, setAlert] = useAlertBanner();
  const { rows, phase, error, stop, retry } = useSafeDiscovery(session);
  const [recovering, setRecovering] = useState<string>();

  const funded = rows.filter(row => row.status === 'funded');
  const failed = rows.filter(row => row.status === 'error');
  const scanning = phase === 'scanning';
  const finished = phase === 'done' && failed.length === 0;

  async function recover({ slot, account }: SafeDiscoveryRow) {
    setAlert(undefined);
    setRecovering(`${slot}/${account}`);
    try {
      const recoverData = await window.commands.recoverSafeWallet({
        ...session,
        target: { slot, account },
      });
      assert(
        typeof recoverData === 'object' &&
          recoverData !== null &&
          isRecoveryTransaction(recoverData),
        'Fully-signed recovery transaction not detected.'
      );
      const chainData = await window.queries.getChain(coin);
      const { filePath } = await window.commands.showSaveDialog({
        filters: [{ name: 'Custom File Type', extensions: ['json'] }],
        defaultPath: `~/${chainData}-recovery-${Date.now()}.json`,
      });
      if (!filePath) throw new Error('No file path selected');
      await window.commands.writeFile(
        filePath,
        JSON.stringify(recoverData, bigintToString, 2),
        { encoding: 'utf-8' }
      );
      const txHex = getTxHex(recoverData);
      navigate(
        `/${env}/non-bitgo-recovery/${coin}/success`,
        txHex ? { state: { txHex } } : undefined
      );
    } catch (err) {
      setAlert(ipcErrorMessage(err));
      setRecovering(undefined);
    }
  }

  return (
    <>
      <h4 className="tw-text-body tw-font-semibold tw-border-b-0.5 tw-border-solid tw-border-gray-700 tw-mb-4">
        Wallets in this Safe
      </h4>
      <div className="tw-mb-4 tw-text-label-1 tw-text-gray-900" role="status">
        {scanning &&
          `Scanning for wallets with funds... ${rows.length} checked, ${funded.length} found`}
        {phase === 'stopped' && 'Scan stopped.'}
        {finished && funded.length > 0 && 'Scan complete.'}
        {finished &&
          funded.length === 0 &&
          'No wallets with funds found in the scanned range.'}
      </div>
      {(phase === 'failed' || failed.length > 0) && (
        <div className="tw-mb-4">
          <Notice
            Variant="Secondary"
            IconLeft={<Icon Name="warning-sign" Size="small" />}
          >
            {phase === 'failed'
              ? (error ?? 'The scan failed.')
              : `${failed.length} wallet${failed.length === 1 ? '' : 's'} could not be scanned: ${failed[0].error ?? 'unknown error'}`}
          </Notice>
        </div>
      )}
      {funded.length > 0 && (
        <ul
          aria-label="Wallets with funds"
          className="tw-mb-4 tw-list-none tw-p-0"
        >
          {funded.map(row => (
            <li
              key={`${row.slot}/${row.account}`}
              className="tw-flex tw-items-center tw-justify-between tw-border tw-border-solid tw-border-gray-500 tw-rounded tw-px-4 tw-py-2 tw-mb-2"
            >
              <span className="tw-text-label-1">Wallet {row.account}</span>
              <Button
                Variant="primary"
                Width="hug"
                type="button"
                aria-label={`Recover wallet ${row.account}`}
                Disabled={recovering !== undefined}
                disabled={recovering !== undefined}
                onClick={() => void recover(row)}
              >
                {recovering === `${row.slot}/${row.account}`
                  ? 'Recovering...'
                  : 'Recover'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="tw-flex tw-flex-col-reverse sm:tw-justify-between sm:tw-flex-row tw-gap-1 tw-mt-4">
        <Button
          Tag={Link}
          to={`/${env}/non-bitgo-recovery/${coin}`}
          Variant="secondary"
          Width="hug"
        >
          Back
        </Button>
        {scanning ? (
          <Button Variant="secondary" Width="hug" type="button" onClick={stop}>
            Stop
          </Button>
        ) : (
          (phase === 'failed' || failed.length > 0 || phase === 'stopped') && (
            <Button Variant="primary" Width="hug" type="button" onClick={retry}>
              {phase === 'stopped' ? 'Scan again' : 'Retry'}
            </Button>
          )
        )}
      </div>
    </>
  );
}

// The keycard and password only exist in memory (see
// SafeRecoverySessionProvider), so a reload or a direct visit lands back on
// the keycard form.
export function SafeDiscovery() {
  const { env, coin } = useParams<'env' | 'coin'>();
  const environment = safeEnv(env);
  const [session] = useSafeRecoverySession();

  if (!coin || !session) {
    return <Navigate to={`/${environment}/non-bitgo-recovery`} replace />;
  }
  return (
    <SafeDiscoveryScreen env={environment} coin={coin} session={session} />
  );
}
