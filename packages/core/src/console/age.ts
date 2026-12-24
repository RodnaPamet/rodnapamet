import { Refusal, type AgeCorrection } from '@rodnapamet/contracts';
import type { SignedIn } from '@rodnapamet/db';
import { admissionOf, dayInBulgaria, may } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { holdToChange } from './hold.ts';
import type { ConsoleTools } from './open.ts';

/**
 * Corrects the age of a member who has typed it wrong and has told us. Nobody can do it alone, because
 * whoever is too young for something would. Whoever turns out to be under 14 may have no profile at all,
 * and no correction puts that right.
 */
export async function correctAge(
  staff: SignedIn,
  memberId: string,
  { bornOn, reason }: AgeCorrection,
  { database, clock }: ConsoleTools,
): Promise<void> {
  const now = clock.now();
  const admission = admissionOf(bornOn, dayInBulgaria(now));
  if (admission === 'wrong' || admission === 'too_young') {
    throw new Refusal('bad_request', { fields: ['body.bornOn'] });
  }
  const { grownUpOn } = admission;
  await database.withSystem('Correct the age of a member', async (tx) => {
    await holdToChange(tx, staff, memberId, now, (who) => may(who, 'correct_age'));
    const { count } = await tx.profile.updateMany({
      where: { memberId },
      data: { grownUpOn: grownUpOn === null ? null : new Date(grownUpOn) },
    });
    // They have not told us their age yet, and can do that themselves.
    if (count === 0) throw new Refusal('conflict');
    // Last, and before the rest is kept: what cannot be written down does not happen.
    await writeDown(database, staff.member, {
      action: 'age_corrected',
      to: memberId,
      purpose: 'help',
      reason,
    });
  });
}
