import { describe, expect, it } from 'vitest';
import { ipcErrorMessage } from '.';

describe('ipcErrorMessage', () => {
  it('drops the channel prefix Electron adds to a handler error', () => {
    expect(
      ipcErrorMessage(
        new Error(
          "Error invoking remote method 'discoverSafeWallets': Error: unable to decrypt the safe keycard"
        )
      )
    ).toBe('unable to decrypt the safe keycard');
  });

  it('keeps an error message that has no prefix', () => {
    expect(ipcErrorMessage(new Error('No file path selected'))).toBe(
      'No file path selected'
    );
  });

  it('keeps a message that merely mentions a remote method later on', () => {
    expect(
      ipcErrorMessage(new Error("failed: Error invoking remote method 'x': y"))
    ).toBe("failed: Error invoking remote method 'x': y");
  });

  it('stringifies a non-Error rejection', () => {
    expect(ipcErrorMessage('boom')).toBe('boom');
  });
});
