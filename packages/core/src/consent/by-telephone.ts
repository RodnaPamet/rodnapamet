import type { ConsentsWish, StandingConsent } from '@rodnapamet/contracts';
import type { SignedIn, SystemTransaction } from '@rodnapamet/db';
import { may } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { whom } from '../console/find.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';
import { endConsent } from './end.ts';
import { publishedIn, standing, type Whose } from './standing.ts';
import { hashOf, mustExist, ofMember } from './take-back.ts';

/**
 * What somebody who has called agrees to today, so that our team can take it back for them. It is written
 * down also when there is nothing, because that says something about them too. Of whom it was is in the
 * record only if they have an account: a slip belongs to nobody that we could name, and to one photograph or
 * recording several people may have agreed.
 */
export async function consentsOfCaller(
  staff: SignedIn,
  { reason, ...wish }: ConsentsWish,
  { database, clock }: StaffTools,
): Promise<StandingConsent[]> {
  const { member, consents } = await database.withSystem(
    'Find what a caller has agreed to',
    async (tx) => {
      await mustBeAllowed(tx, staff, clock.now(), (who) => may(who, 'see_consent', null));
      const { member, whose } = await callerOf(tx, wish);
      return { member, consents: whose ? await standing(tx, whose, publishedIn(tx)) : [] };
    },
  );
  await writeDown(database, staff.member, {
    action: 'consents_opened',
    purpose: 'request',
    reason,
    ...(member && { to: member.id }),
    ...(wish.by === 'item' && { item: wish.item }),
  });
  return consents;
}

type HowKnown = ConsentsWish extends infer Wish
  ? Wish extends ConsentsWish
    ? Omit<Wish, 'reason'>
    : never
  : never;

async function callerOf(tx: SystemTransaction, wish: HowKnown): Promise<Caller> {
  if (wish.by === 'code') {
    return { member: null, whose: { slip: { codeHash: await hashOf(wish.code) } } };
  }
  if (wish.by === 'item') return { member: null, whose: { thingId: wish.item } };
  const member = await tx.member.findUnique({
    where: whom(wish),
    select: { id: true, email: true },
  });
  if (member) return { member, whose: ofMember(member.id, member.email) };
  // Our news also go to people who have no account.
  return { member, whose: wish.by === 'email' ? { newsReader: { email: wish.email } } : null };
}

interface Caller {
  readonly member: { readonly id: string } | null;
  readonly whose: Whose | null;
}

/** Somebody of our team takes a consent back for a person who has called. Again it changes nothing. */
export const takeBackByTelephone = (
  staff: SignedIn,
  consentId: string,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Take back what a caller has agreed to', async (tx) => {
    const at = clock.now();
    await mustBeAllowed(tx, staff, at, (who) => may(who, 'see_consent', null));
    const { memberId } = await mustExist(tx, { id: consentId });
    const ended = await endConsent(tx, {
      consentId,
      at,
      way: 'telephone',
      takenBy: staff.member.id,
    });
    if (ended === 0) return;
    // Last, and before the rest is kept: what cannot be written down does not happen.
    await writeDown(database, staff.member, {
      action: 'consent_taken_back',
      ...(memberId !== null && { to: memberId }),
    });
  });
