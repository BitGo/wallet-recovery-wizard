import { test, expect } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import { launchApp } from '../utxo/helpers';

// Each stub follows removeHandler because the app already registered the real
// one.
function stubSafeHandlers(
  app: ElectronApplication,
  { isSafe }: { isSafe: boolean }
) {
  return app.evaluate(({ ipcMain }, safe) => {
    for (const ch of [
      'isSafeKeycard',
      'setBitGoEnvironment',
      'getChain',
      'discoverSafeWallets',
      'recoverSafeWallet',
      'cancelSafeRecovery',
      'recover',
      'showSaveDialog',
      'writeFile',
    ])
      ipcMain.removeHandler(ch);

    let stopScan: (() => void) | undefined;
    ipcMain.handle('isSafeKeycard', () => safe);
    ipcMain.handle('setBitGoEnvironment', () => undefined);
    ipcMain.handle('getChain', () => 'tbtc');
    ipcMain.handle('discoverSafeWallets', async event => {
      const row = (account: number, status: string) => ({
        slot: 'secp256k1Multisig',
        account,
        status,
      });
      event.sender.send('safeRecoveryProgress', row(0, 'empty'));
      event.sender.send('safeRecoveryProgress', row(1, 'funded'));
      await new Promise<void>(resolve => {
        stopScan = resolve;
      });
      return [row(0, 'empty'), row(1, 'funded')];
    });
    ipcMain.handle('cancelSafeRecovery', () => stopScan?.());
    ipcMain.handle('recoverSafeWallet', () => ({ txHex: 'deadbeef01020304' }));
    ipcMain.handle('recover', () => ({ txHex: 'deadbeef01020304' }));
    ipcMain.handle('showSaveDialog', () => ({
      filePath: '/tmp/test-safe-recovery.json',
      canceled: false,
    }));
    ipcMain.handle('writeFile', () => undefined);
  }, isSafe);
}

async function submitKeycardForm(page: Page) {
  await page.evaluate(() => {
    window.location.hash = '/test/non-bitgo-recovery/tbtc';
  });
  await page.waitForSelector('[name="userKey"]');
  await page.fill('[name="userKey"]', 'boxA');
  await page.fill('[name="backupKey"]', 'boxB');
  await page.fill('[name="bitgoKey"]', 'boxC');
  await page.fill('[name="walletPassphrase"]', 'test-passphrase-123');
  await page.fill(
    '[name="recoveryDestination"]',
    'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'
  );
  await page.fill('[name="apiKey"]', 'blockchair-test-api-key');
  await page.click('button[type="submit"]');
}

test.describe('Safe wallet discovery', () => {
  let app: ElectronApplication;
  let page: Page;

  test.afterEach(async () => {
    await app.close();
  });

  test('a Safe keycard opens the discovery screen and lists funded wallets only', async () => {
    ({ app, page } = await launchApp());
    await stubSafeHandlers(app, { isSafe: true });
    await submitKeycardForm(page);

    await page.waitForURL(/non-bitgo-recovery\/tbtc\/safe/);
    await expect(page.getByText('Wallets in this Safe')).toBeVisible();
    await expect(page.getByText('Wallet 1', { exact: true })).toBeVisible();
    await expect(page.getByText('Wallet 0', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  });

  test('Stop ends the scan, keeps the wallets found and offers a rescan', async () => {
    ({ app, page } = await launchApp());
    await stubSafeHandlers(app, { isSafe: true });
    await submitKeycardForm(page);

    await page.getByRole('button', { name: 'Stop' }).click();

    await expect(page.getByText('Scan stopped.')).toBeVisible();
    await expect(page.getByText('Wallet 1', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Scan again' })
    ).toBeVisible();
  });

  test('recovering a wallet saves the file and opens the success page', async () => {
    ({ app, page } = await launchApp());
    await stubSafeHandlers(app, { isSafe: true });
    await submitKeycardForm(page);
    await page.getByRole('button', { name: 'Stop' }).click();

    await page.getByRole('button', { name: 'Recover wallet 1' }).click();

    await page.waitForURL(/non-bitgo-recovery\/tbtc\/success/, {
      timeout: 10_000,
    });
    await expect(page.getByText('We recommend')).toBeVisible();
  });

  test('a normal keycard keeps the standard single-step flow', async () => {
    ({ app, page } = await launchApp());
    await stubSafeHandlers(app, { isSafe: false });
    await submitKeycardForm(page);

    await page.waitForURL(/non-bitgo-recovery\/tbtc\/success/, {
      timeout: 10_000,
    });
    expect(page.url()).not.toMatch(/\/safe/);
  });

  test('opening the discovery route directly returns to the keycard form', async () => {
    ({ app, page } = await launchApp());
    await stubSafeHandlers(app, { isSafe: true });
    await page.evaluate(() => {
      window.location.hash = '/test/non-bitgo-recovery/tbtc/safe';
    });

    await page.waitForURL(/non-bitgo-recovery$/);
  });
});
