import type { Database } from '@rodnapamet/db';
import { hashSlipCode } from '../accounts/hash.ts';
import { slipCodeFor } from '../accounts/tokens.ts';
import type { Clock } from '../clock.ts';

export interface ConsentTools {
  readonly database: Pick<Database, 'withViewer' | 'withSystem'>;
  readonly clock: Clock;
}

export interface SlipTools extends ConsentTools {
  /** The codes on slips are calculated from it. Slips that exist work on when it changes. */
  readonly linkSecret: string;
}

/**
 * The digits on a slip, which are kept nowhere. We calculate them again, and make sure that they still
 * open the slip: with another secret they would not, and nobody should get a code that opens nothing.
 */
export async function codeOf(
  slip: { readonly id: string; readonly codeHash: Uint8Array },
  linkSecret: string,
): Promise<string> {
  const digits = slipCodeFor(linkSecret, slip.id);
  if (!(await hashSlipCode(digits)).equals(slip.codeHash)) {
    throw new Error('LINK_SECRET has changed since this slip was made, so its code is lost.');
  }
  return digits;
}
