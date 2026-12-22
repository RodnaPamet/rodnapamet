import { describe, expect, it } from 'vitest';
import {
  appAddress,
  appCode,
  keyFor,
  newAppSecret,
  openSecret,
  sealSecret,
  stepAt,
  stepOf,
} from '../../src/accounts/app-code.ts';

/** The secret in the examples of RFC 4226 and RFC 6238. */
const SECRET = Buffer.from('12345678901234567890');
const at = (seconds: number) => new Date(seconds * 1000);

describe('the code of an app', () => {
  // Appendix B of RFC 6238. There the codes have eight figures, of which the apps show the last six.
  it.each([
    [59, '287082'],
    [1_111_111_109, '081804'],
    [1_111_111_111, '050471'],
    [1_234_567_890, '005924'],
    [2_000_000_000, '279037'],
    [20_000_000_000, '353130'],
  ])('is at second %i what the standard says', (second, code) => {
    expect(appCode(SECRET, stepAt(at(second)))).toBe(code);
  });

  it('is right for half a minute before and after its own', () => {
    const now = at(1_234_567_890);
    const around = [-2, -1, 0, 1, 2].map((distance) => stepAt(now) + distance);

    expect(around.map((step) => stepOf(SECRET, appCode(SECRET, step), now))).toEqual([
      undefined,
      ...around.slice(1, 4),
      undefined,
    ]);
  });

  it('may be typed in two halves, as the app shows it', () => {
    const now = at(59);

    expect(stepOf(SECRET, ' 287 082', now)).toBe(1);
    expect(stepOf(SECRET, '28708', now)).toBeUndefined();
    expect(stepOf(SECRET, '', now)).toBeUndefined();
  });
});

describe('the secret of an app', () => {
  it('is another one each time', () => {
    expect(newAppSecret()).toHaveLength(20);
    expect(newAppSecret()).not.toEqual(newAppSecret());
  });

  // The examples of RFC 4648, without the signs that only fill up.
  it.each([
    ['', ''],
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
  ])('of "%s" is typed as "%s"', (secret, key) => {
    expect(keyFor(Buffer.from(secret))).toBe(key);
  });

  it('goes into the app with the name of the account', () => {
    const address = new URL(appAddress(keyFor(SECRET), 'ana+1@example.org'));

    expect(address.href).toMatch(/^otpauth:\/\/totp\/RodnaPamet:ana%2B1%40example\.org\?/u);
    expect(Object.fromEntries(address.searchParams)).toEqual({
      secret: keyFor(SECRET),
      issuer: 'RodnaPamet',
      algorithm: 'SHA1',
      digits: '6',
      period: '30',
    });
  });
});

describe('the sealed secret', () => {
  const [ANA, IVA] = ['7d3f8f5a-ana', '1c0e2b44-iva'];
  const [OLD, NEW] = ['the key of last year', 'the key of this year'];

  it('opens for the same member only', () => {
    const sealed = sealSecret(SECRET, ANA, [NEW]);

    expect(openSecret(sealed, ANA, [NEW])).toEqual(SECRET);
    expect(() => openSecret(sealed, IVA, [NEW])).toThrow('None of the SECOND_STEP_KEYS');
  });

  it('opens with the old key too, as long as we keep it', () => {
    const sealed = sealSecret(SECRET, ANA, [OLD]);

    expect(openSecret(sealed, ANA, [NEW, OLD])).toEqual(SECRET);
    expect(() => openSecret(sealed, ANA, [NEW])).toThrow('None of the SECOND_STEP_KEYS');
    expect(openSecret(sealSecret(SECRET, ANA, [NEW, OLD]), ANA, [NEW])).toEqual(SECRET);
  });

  it('does not show that two members have the same, and does not open after a change', () => {
    const sealed = sealSecret(SECRET, ANA, [NEW]);
    expect(sealSecret(SECRET, ANA, [NEW])).not.toEqual(sealed);

    const changed = sealed.with(15, (sealed[15] ?? 0) ^ 1);
    expect(() => openSecret(changed, ANA, [NEW])).toThrow('None of the SECOND_STEP_KEYS');
  });
});
