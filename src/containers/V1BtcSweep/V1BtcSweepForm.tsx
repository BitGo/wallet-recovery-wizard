import { Form, FormikHelpers, FormikProvider, useFormik } from 'formik';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as Yup from 'yup';
import { Button, FormikPasswordfield, FormikTextfield } from '~/components';
import { FormikFilefield } from '~/components/FormikFilefield';
import { mapSdkErrorToAlert } from '~/helpers';
import { V1Unspent } from './types';

const validationSchema = Yup.object({
  walletId: Yup.string().required(),
  walletPassphrase: Yup.string().required(),
  unspents: Yup.mixed().test(
    'unspents-required',
    'Upload a file or fetch unspents from the wallet',
    value =>
      (typeof File !== 'undefined' && value instanceof File) ||
      (Array.isArray(value) && value.length > 0)
  ),
  destinationAddress: Yup.string().required(),
  encryptedUserKey: Yup.string().required(),
  otp: Yup.string().required(),
}).required();

export type V1BtcSweepFormValues = {
  walletId: string;
  walletPassphrase: string;
  unspents: File | V1Unspent[] | undefined;
  destinationAddress: string;
  encryptedUserKey: string;
  otp: string;
};

export type V1BtcSweepFormProps = {
  onSubmit: (
    values: V1BtcSweepFormValues,
    formikHelpers: FormikHelpers<V1BtcSweepFormValues>
  ) => void | Promise<void>;
  onFetchUnspents: (walletId: string) => Promise<V1Unspent[] | Error>;
};

type FetchedSummary = {
  count: number;
  total: number;
  walletId: string;
};

export function V1BtcSweepForm({
  onSubmit,
  onFetchUnspents,
}: V1BtcSweepFormProps) {
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | undefined>();
  const [fetchedSummary, setFetchedSummary] = useState<
    FetchedSummary | undefined
  >();
  const [fileInputKey, setFileInputKey] = useState(0);

  const formik = useFormik<V1BtcSweepFormValues>({
    onSubmit: async (values, helpers) => {
      if (
        Array.isArray(values.unspents) &&
        fetchedSummary?.walletId !== values.walletId.trim()
      ) {
        setFetchError(
          'Wallet ID changed since unspents were fetched. Fetch again or upload a file.'
        );
        helpers.setSubmitting(false);
        return;
      }
      await onSubmit(values, helpers);
    },
    initialValues: {
      walletId: '',
      walletPassphrase: '',
      unspents: undefined,
      destinationAddress: '',
      encryptedUserKey: '',
      otp: '',
    },
    validationSchema,
  });

  const handleFetchUnspents = async () => {
    const walletId = formik.values.walletId.trim();
    setFetchError(undefined);
    if (!walletId) {
      setFetchError('Wallet ID is required before fetching unspents');
      return;
    }

    setFetching(true);
    try {
      const result = await onFetchUnspents(walletId);
      if (result instanceof Error) {
        setFetchedSummary(undefined);
        setFetchError(mapSdkErrorToAlert(result.message));
        return;
      }
      if (result.length === 0) {
        setFetchedSummary(undefined);
        setFetchError('No unspents found for this wallet');
        await formik.setFieldValue('unspents', undefined);
        await formik.setFieldTouched('unspents', true, false);
        setFileInputKey(key => key + 1);
        return;
      }

      const total = result.reduce((sum, unspent) => sum + unspent.value, 0);
      setFetchedSummary({ count: result.length, total, walletId });
      await formik.setFieldValue('unspents', result);
      await formik.setFieldTouched('unspents', true, false);
      setFileInputKey(key => key + 1);
    } catch (error) {
      setFetchedSummary(undefined);
      setFetchError(
        error instanceof Error
          ? mapSdkErrorToAlert(error.message)
          : 'Failed to fetch unspents'
      );
    } finally {
      setFetching(false);
    }
  };

  return (
    <FormikProvider value={formik}>
      <Form>
        <div className="tw-mb-4">
          <FormikTextfield
            HelperText={`This is the wallet ID of the wallet from where to sweep.`}
            Label="Wallet ID"
            name="walletId"
            Width="fill"
          />
        </div>
        <div className="tw-mb-4">
          <FormikPasswordfield
            HelperText={`The wallet passphrase of the wallet from where to sweep.`}
            Label="Wallet Passphrase"
            name="walletPassphrase"
            Width="fill"
          />
        </div>
        <div className="tw-mb-4">
          <FormikTextfield
            HelperText={`The encrypted user private key for the wallet.`}
            Label="Encrypted User Private Key"
            name="encryptedUserKey"
            Width="fill"
          />
        </div>
        <div className="tw-mb-4">
          <FormikTextfield
            HelperText={`The address your sweep transaction will send to.`}
            Label="Destination Address"
            name="destinationAddress"
            Width="fill"
          />
        </div>
        <div className="tw-mb-4">
          <div className="tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-end">
            <div className="tw-flex-1">
              <FormikFilefield
                key={fileInputKey}
                name="tx"
                accept=".json"
                Width="fill"
                Label="Upload unspents file"
                onChange={event => {
                  setFetchedSummary(undefined);
                  setFetchError(undefined);
                  formik
                    .setFieldValue('unspents', event.currentTarget.files?.[0])
                    .catch(console.error);
                }}
              />
            </div>
            <Button
              type="button"
              Variant="secondary"
              Width="hug"
              Disabled={
                fetching || formik.isSubmitting || !formik.values.walletId
              }
              disabled={
                fetching || formik.isSubmitting || !formik.values.walletId
              }
              onClick={() => void handleFetchUnspents()}
            >
              {fetching ? 'Fetching...' : 'Fetch from wallet'}
            </Button>
          </div>
          {fetchedSummary && (
            <div className="tw-mt-2 tw-text-label-2 tw-text-gray-700">
              Fetched {fetchedSummary.count} unspents ({fetchedSummary.total}{' '}
              sats / {(fetchedSummary.total / 1e8).toFixed(8)} BTC) from the
              wallet.
              {fetchedSummary.count > 200 && (
                <div className="tw-mt-1 tw-text-amber-600">
                  Large sweep: this may produce a very large transaction.
                  Consider splitting the sweep.
                </div>
              )}
            </div>
          )}
          {fetchError && (
            <div className="tw-mt-2 tw-text-label-2 tw-text-red-500">
              {fetchError}
            </div>
          )}
        </div>
        <div className="tw-mb-4">
          <FormikTextfield
            HelperText={`2FA`}
            Label="2FA Code"
            name="otp"
            Width="fill"
          />
        </div>

        <div className="tw-flex tw-flex-col-reverse sm:tw-justify-between sm:tw-flex-row tw-gap-1 tw-mt-4">
          <Button Tag={Link} to="/" Variant="secondary" Width="hug">
            Cancel
          </Button>
          <Button
            Variant="primary"
            Width="hug"
            type="submit"
            Disabled={formik.isSubmitting}
            disabled={formik.isSubmitting}
          >
            {formik.isSubmitting ? 'Sweeping...' : 'Sweep Funds'}
          </Button>
        </div>
      </Form>
    </FormikProvider>
  );
}
