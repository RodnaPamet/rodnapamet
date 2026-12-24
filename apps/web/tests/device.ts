import { vi } from 'vitest';

/** What a device says when it does not give a passkey. */
export const unwilling = (name: string) => () => Promise.reject(new DOMException('', name));

const signed = (response: object) => ({ toJSON: () => ({ id: 'a-key', response }) });

/** Puts a device with passkeys under the page, for jsdom has none. It does everything that it is asked. */
export function teachPasskeys() {
  const create = vi.fn(() =>
    Promise.resolve<unknown>(
      signed({
        clientDataJSON: 'made',
        authenticatorData: 'here',
        publicKey: 'open',
        attestationObject: 'nobody needs this',
      }),
    ),
  );
  const get = vi.fn(() =>
    Promise.resolve<unknown>(
      signed({
        clientDataJSON: 'asked',
        authenticatorData: 'here',
        signature: 'by hand',
        userHandle: 'nobody needs this',
      }),
    ),
  );
  const signalUnknownCredential = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'credentials', { value: { create, get }, configurable: true });
  const same = (options: object) => options;
  vi.stubGlobal('PublicKeyCredential', {
    parseCreationOptionsFromJSON: same,
    parseRequestOptionsFromJSON: same,
    signalUnknownCredential,
  });
  return { create, get, signalUnknownCredential };
}
