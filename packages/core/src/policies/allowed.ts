import { Refusal } from '@rodnapamet/contracts';
import { standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import type { Standing } from '@rodnapamet/domain';

/**
 * Refuses somebody of our team who may not do this. Their rights are read again in the transaction that
 * does the work, because they can have ended since the request came in.
 */
export async function mustBeAllowed(
  tx: SystemTransaction,
  staff: SignedIn,
  now: Date,
  isAllowed: (who: Standing | undefined) => boolean,
): Promise<void> {
  if (!isAllowed(await standingNow(tx, staff, now))) throw new Refusal('forbidden');
}
