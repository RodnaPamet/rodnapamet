import { createPublicKey, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { passkeySite, readMade, readShown } from '../../src/accounts/passkey-proof.ts';
import { testPasskey, type Told } from '../../src/testing/index.ts';
import examples from '../data/webauthn.json' with { type: 'json' };

const SITE = { id: 'example.org', origin: 'https://example.org' };
const { usual, longName, insideAnotherPage, rsa, otherCurve } = examples;
const bytes = (text: string) => Buffer.from(text, 'base64url');
const publicKeyOf = (made: { publicKey: string }) => bytes(made.publicKey);

const WISH = { rp: { id: SITE.id, name: '' }, challenge: 'question' };
const QUESTION = { rpId: SITE.id, challenge: 'question' };

/** Only what a device would tell us of such a key. Nobody could sign with it. */
const rsaKey = (bits: number) => {
  const n = Buffer.alloc(bits / 8, 0xff).toString('base64url');
  return createPublicKey({ format: 'jwk', key: { kty: 'RSA', n, e: 'AQAB' } });
};

/** What is wrong with a device or a page that should not get in. */
const LIES: readonly (readonly [string, Partial<Told>])[] = [
  ['is for something else', { type: 'payment.get' }],
  ['comes from another site', { origin: 'https://example.com' }],
  ['comes from the same site without encryption', { origin: 'http://example.org' }],
  ['comes from a page inside another one', { crossOrigin: true }],
  ['belongs to another site', { siteId: 'example.com' }],
  ['says that nobody was there', { flags: 0b100_0100 }],
  ['says that somebody was there, but not who', { flags: 0b100_0001 }],
];

describe('the examples of the standard', () => {
  it('are read when a passkey is made', () => {
    for (const { made, credential } of [usual, rsa]) {
      expect(readMade(made, SITE)).toEqual({
        challenge: made.challenge,
        credential,
        publicKey: Uint8Array.from(publicKeyOf(made)),
      });
    }
  });

  it('are read when somebody signs in', () => {
    for (const { made, shown, credential } of [usual, longName]) {
      expect(readShown({ id: credential, ...shown }, publicKeyOf(made), SITE)).toEqual({
        challenge: shown.challenge,
        counter: 0,
      });
    }
  });

  it('are refused where we are stricter', () => {
    const { made, shown, credential: id } = insideAnotherPage;
    expect(readMade(made, SITE)).toBeUndefined();
    expect(readShown({ id, ...shown }, publicKeyOf(made), SITE)).toBeUndefined();
    // Keys of a kind that we do not ask for.
    expect(readMade(otherCurve.made, SITE)).toBeUndefined();
    // It says that somebody was there, but not who.
    expect(readShown({ id, ...rsa.shown }, publicKeyOf(rsa.made), SITE)).toBeUndefined();
  });
});

describe('a new passkey', () => {
  const passkey = testPasskey({ origin: SITE.origin });

  it.each(LIES)('is refused when it %s', (_, lies) => {
    const allowed = lies.type === undefined ? lies : { type: 'webauthn.get' };
    expect(readMade(passkey.made(WISH), SITE)).toBeDefined();
    expect(readMade(passkey.made(WISH, allowed), SITE)).toBeUndefined();
  });

  it('has a name of 16 to 1023 bytes', () => {
    const named = (length: number) =>
      readMade(testPasskey({ origin: SITE.origin, name: randomBytes(length) }).made(WISH), SITE);

    expect(named(15)).toBeUndefined();
    expect(bytes(named(16)?.credential ?? '')).toHaveLength(16);
    expect(bytes(named(1023)?.credential ?? '')).toHaveLength(1023);
    expect(named(1024)).toBeUndefined();
  });

  it('is whole', () => {
    const made = passkey.made(WISH);
    const data = bytes(made.authenticatorData);
    for (const length of [0, 36, 37, 54, data.length - 1]) {
      const authenticatorData = data.subarray(0, length).toString('base64url');
      expect(readMade({ ...made, authenticatorData }, SITE)).toBeUndefined();
    }
    for (const clientDataJSON of ['', 'e30', Buffer.from('null').toString('base64url')]) {
      expect(readMade({ ...made, clientDataJSON }, SITE)).toBeUndefined();
    }
    expect(readMade({ ...made, publicKey: 'AAAA' }, SITE)).toBeUndefined();
  });

  it('has a key that is strong enough', () => {
    const made = testPasskey({ origin: SITE.origin }).made(WISH);
    const withKey = (key: KeyObject) => {
      const publicKey = key.export({ type: 'spki', format: 'der' }).toString('base64url');
      return readMade({ ...made, publicKey }, SITE);
    };

    expect(withKey(generateKeyPairSync('ed25519').publicKey)).toBeDefined();
    expect(withKey(rsaKey(2048))).toBeDefined();
    expect(withKey(rsaKey(2040))).toBeUndefined();
    expect(withKey(rsaKey(1024))).toBeUndefined();
    const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
    expect(withKey(publicKey)).toBeUndefined();
    expect(withKey(generateKeyPairSync('x25519').publicKey)).toBeUndefined();
  });
});

describe('an answer', () => {
  const keys = generateKeyPairSync('ed25519');
  const passkey = testPasskey({ origin: SITE.origin, keys });
  const publicKey = keys.publicKey.export({ type: 'spki', format: 'der' });

  it('brings our question back, and how often the device has signed', () => {
    const answer = passkey.answer(QUESTION, { counter: 4_000_000_000 });
    expect(readShown(answer, publicKey, SITE)).toEqual({
      challenge: 'question',
      counter: 4_000_000_000,
    });
  });

  it.each(LIES)('is refused when it %s', (_, lies) => {
    expect(readShown(passkey.answer(QUESTION, lies), publicKey, SITE)).toBeUndefined();
  });

  it('is refused when something has changed after it was signed', () => {
    const answer = passkey.answer(QUESTION);
    const other = passkey.answer({ ...QUESTION, challenge: 'another' }, { counter: 1 });
    for (const part of ['clientDataJSON', 'authenticatorData', 'signature'] as const) {
      const mixed = { ...answer, [part]: other[part] };
      expect(readShown(mixed, publicKey, SITE)).toBeUndefined();
    }
  });

  it('is refused when another passkey has signed it', () => {
    const answer = testPasskey({ origin: SITE.origin }).answer(QUESTION);
    expect(readShown(answer, publicKey, SITE)).toBeUndefined();
    expect(readShown(answer, publicKeyOf(usual.made), SITE)).toBeUndefined();
  });
});

it('gives passkeys the name of the site without "www"', () => {
  expect(passkeySite('https://www.site.invalid')).toEqual({
    id: 'site.invalid',
    origin: 'https://www.site.invalid',
  });
  expect(passkeySite('http://localhost:3000')).toEqual({
    id: 'localhost',
    origin: 'http://localhost:3000',
  });
});
