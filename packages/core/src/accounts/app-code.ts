import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { isSame } from './tokens.ts';

/** The apps know these numbers by heart: many of them read no others from the picture. */
const STEP_SECONDS = 30;
const DIGITS = 6;
/** As long as what the hash makes, which RFC 4226 recommends. */
const SECRET_BYTES = 20;

/** From which the app of one member makes its codes. */
export const newAppSecret = (): Buffer => randomBytes(SECRET_BYTES);

/** In which 30 seconds since 1970 a moment lies. */
export const stepAt = (moment: Date): number => Math.floor(moment.getTime() / 1000 / STEP_SECONDS);

/** The code that the app shows during a step: RFC 6238, with SHA-1 as all the apps do it. */
export function appCode(secret: Uint8Array, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', secret).update(counter).digest();
  const start = hash.readUInt8(hash.length - 1) % 16;
  const number = hash.readUInt32BE(start) % 2 ** 31;
  return String(number % 10 ** DIGITS).padStart(DIGITS, '0');
}

/**
 * To which step a code belongs, or nothing if it is wrong. The one before and the one after are right
 * too, because people type slowly and telephones do not all know the time.
 */
export function stepOf(secret: Uint8Array, code: string, now: Date): number | undefined {
  const digits = code.replaceAll(/\s/gu, '');
  const around = [-1, 0, 1].map((distance) => stepAt(now) + distance);
  // All three are compared, so the time does not tell which of them it was.
  return around.filter((step) => isSame(digits, appCode(secret, step))).at(-1);
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** The secret in letters and figures (RFC 4648), for whoever types it instead of reading the picture. */
export const keyFor = (secret: Uint8Array): string =>
  Array.from(secret, (byte) => byte.toString(2).padStart(8, '0'))
    .join('')
    .replaceAll(/.{1,5}/gu, (bits) => LETTERS.charAt(Number.parseInt(bits.padEnd(5, '0'), 2)));

/** What the picture says, and what a link on a telephone opens. The app shows the account by its name. */
export function appAddress(key: string, account: string): string {
  const issuer = 'RodnaPamet';
  const facts = { secret: key, issuer, algorithm: 'SHA1', digits: DIGITS, period: STEP_SECONDS };
  const query = Object.entries(facts).map(([name, value]) => `${name}=${value}`);
  return `otpauth://totp/${issuer}:${encodeURIComponent(account)}?${query.join('&')}`;
}

const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const CIPHER = 'aes-256-gcm';

/** One key in the settings opens nothing else, whatever we will encrypt with it later. */
const keyFrom = (key: string) =>
  Buffer.from(hkdfSync('sha256', key, '', 'the secret of an authenticator app', 32));

/**
 * Encrypts the secret of an app for the database. It opens only for the same member, so nobody who can
 * write there gives somebody else their own app.
 */
export function sealSecret(
  secret: Uint8Array,
  memberId: string,
  [key]: AppKeys,
): Uint8Array<ArrayBuffer> {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(CIPHER, keyFrom(key), nonce).setAAD(Buffer.from(memberId));
  const sealed = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Uint8Array.from(Buffer.concat([nonce, sealed, cipher.getAuthTag()]));
}

/** The first one encrypts. The others only open what is older. */
export type AppKeys = readonly [string, ...string[]];

/** The secret as the app has it. It says nothing about the reason if none of the keys fits. */
export function openSecret(sealed: Uint8Array, memberId: string, keys: AppKeys): Buffer {
  for (const key of keys) {
    const opened = openWith(key, sealed, memberId);
    if (opened) return opened;
  }
  throw new Error('None of the SECOND_STEP_KEYS opens the secret of an app.');
}

function openWith(key: string, sealed: Uint8Array, memberId: string): Buffer | undefined {
  const [nonce, tag] = [sealed.subarray(0, NONCE_BYTES), sealed.subarray(-TAG_BYTES)];
  const decipher = createDecipheriv(CIPHER, keyFrom(key), nonce, { authTagLength: TAG_BYTES })
    .setAAD(Buffer.from(memberId))
    .setAuthTag(tag);
  const opened = decipher.update(sealed.subarray(NONCE_BYTES, -TAG_BYTES));
  try {
    return Buffer.concat([opened, decipher.final()]);
  } catch {
    return undefined;
  }
}
