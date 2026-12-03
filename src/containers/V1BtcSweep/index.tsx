import { useNavigate, useParams } from 'react-router-dom';
import { useAlertBanner } from '~/contexts';
import { assert, safeEnv } from '~/helpers';
import { V1BtcSweepForm } from '~/containers/V1BtcSweep/V1BtcSweepForm';
import { V1Unspent } from './types';

function parseBitGoV1Unspents(input: string): V1Unspent[] {
  const unspentsArray = JSON.parse(input) as V1Unspent[];
  assert(unspentsArray.length > 0, 'Unspents file is empty');

  unspentsArray.forEach((unspent, index) => {
    assert(
      unspent.tx_hash !== undefined,
      `Unspent at index ${index} is missing tx_hash`
    );
    assert(
      unspent.tx_output_n !== undefined,
      `Unspent at index ${index} is missing tx_output_n`
    );
    assert(
      unspent.value !== undefined,
      `Unspent at index ${index} is missing value`
    );
    assert(
      typeof unspent.redeemScript === 'string' &&
        unspent.redeemScript.length > 0,
      `Unspent at index ${index} is missing redeemScript`
    );
  });

  return unspentsArray;
}

function readUnspentsFile(file: File): Promise<V1Unspent[]> {
  const { promise, resolve, reject } = Promise.withResolvers<V1Unspent[]>();
  const fileReader = new FileReader();
  fileReader.onload = event => {
    try {
      resolve(parseBitGoV1Unspents(event.target?.result as string));
    } catch (error) {
      reject(error);
    }
  };
  fileReader.onerror = () =>
    reject(fileReader.error ?? new Error('Failed to read unspents file'));
  fileReader.readAsText(file, 'UTF-8');
  return promise;
}

export function V1BtcSweep() {
  const { env } = useParams<'env'>();
  const navigate = useNavigate();
  const [_, setAlert] = useAlertBanner();

  const environment = safeEnv(env);
  const coin = env === 'test' ? 'tbtc' : 'btc';

  return (
    <V1BtcSweepForm
      onFetchUnspents={async walletId => {
        const result = await window.commands.getV1Unspents(coin, walletId);
        return result instanceof Error ? result : result.unspents;
      }}
      onSubmit={async (values, { setSubmitting }) => {
        if (!values.unspents) {
          setAlert('Unspents file or fetched unspents are required');
          return;
        }

        setAlert(undefined);
        const isSdkAuth = await window.queries.isSdkAuthenticated();
        if (!isSdkAuth) {
          setAlert('Not logged in');
          setSubmitting(false);
          navigate(`/${environment}/v1btc-sweep`);
          return;
        }

        try {
          setSubmitting(true);
          const unspents = Array.isArray(values.unspents)
            ? values.unspents
            : await readUnspentsFile(values.unspents);
          await window.commands.unlock(values.otp);
          const chainData = await window.queries.getChain(coin);
          const result = await window.commands.sweepV1(coin, {
            walletId: values.walletId,
            walletPassphrase: values.walletPassphrase,
            recoveryDestination: values.destinationAddress,
            userKey: values.encryptedUserKey,
            unspents,
          });

          const showSaveDialogData = await window.commands.showSaveDialog({
            filters: [
              {
                name: 'Custom File Type',
                extensions: ['json'],
              },
            ],
            defaultPath: `~/${chainData}-fullsigned-tx-${Date.now()}.json`,
          });
          if (!showSaveDialogData.filePath) {
            throw new Error('No file path selected');
          }

          await window.commands.writeFile(
            showSaveDialogData.filePath,
            JSON.stringify(result, null, 2),
            { encoding: 'utf8' }
          );
          navigate(`/${environment}/v1btc-sweep/${coin}/success`);
        } catch (error) {
          console.log(error);
          if (error instanceof Error) {
            setAlert(error.message);
          }
        } finally {
          setSubmitting(false);
        }
      }}
    />
  );
}
