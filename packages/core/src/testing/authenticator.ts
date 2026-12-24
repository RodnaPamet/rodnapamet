import { randomBytes } from 'node:crypto';
import { appCode, sealSecret, stepAt } from '../accounts/app-code.ts';

/** The secret of an app of this member as the database holds it, under this key of the settings. */
export const sealedApp = (memberId: string, key: string): Uint8Array =>
  sealSecret(randomBytes(20), memberId, [key]);

/** What an authenticator app shows at a moment after somebody has typed this key into it. */
export const shownByApp = (key: string, moment: Date): string =>
  appCode(secretIn(key), stepAt(moment));

/** Reads the letters and figures of RFC 4648. */
function secretIn(key: string): Buffer {
  const bits = Array.from(key, (letter) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(letter).toString(2).padStart(5, '0'),
  ).join('');
  return Buffer.from((bits.match(/.{8}/gu) ?? []).map((byte) => Number.parseInt(byte, 2)));
}
