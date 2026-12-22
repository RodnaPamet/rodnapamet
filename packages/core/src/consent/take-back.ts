import { Refusal, type SlipWithdrawal } from '@rodnapamet/contracts';
import { takeBackConsent, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { may, readSlipCode, type Member } from '@rodnapamet/domain';
import { hashSlipCode } from '../accounts/hash.ts';
import { hold } from '../accounts/own-account.ts';
import { mustBeAllowed } from '../policies/allowed.ts';
import type { StaffTools } from '../staff.ts';
import type { ConsentTools } from './slip.ts';

/** A member takes a consent back. Doing it again changes nothing. */
export const takeBackOwn = (
  { id: memberId }: Member,
  consentId: string,
  { database, clock }: ConsentTools,
): Promise<void> =>
  database.withSystem('Take back what a member has agreed to', async (tx) => {
    const { email } = await hold(tx, memberId);
    await mustExist(tx, { id: consentId, ...ofMember(memberId, email) });
    await takeBackConsent(tx, { consentId, at: clock.now(), way: 'account' });
  });

/** Somebody without an account takes a consent back with the code on their slip. */
export async function takeBackByCode(
  { code, consent: consentId }: SlipWithdrawal,
  { database, clock }: ConsentTools,
): Promise<void> {
  const codeHash = await hashOf(code);
  await database.withSystem('Take back what somebody has agreed to', async (tx) => {
    await mustExist(tx, { id: consentId, slip: { codeHash } });
    await takeBackConsent(tx, { consentId, at: clock.now(), way: 'code' });
  });
}

/** Somebody of our team takes a consent back for a person who has called. */
export const takeBackByTelephone = (
  staff: SignedIn,
  consentId: string,
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Take back what a caller has agreed to', async (tx) => {
    const at = clock.now();
    await mustBeAllowed(tx, staff, at, (who) => may(who, 'see_consent', null));
    await mustExist(tx, { id: consentId });
    await takeBackConsent(tx, { consentId, at, way: 'telephone', takenBy: staff.member.id });
  });

/** By what we find the slip of a code. Nobody has a slip for something that is no code at all. */
export async function hashOf(typed: string): Promise<Buffer<ArrayBuffer>> {
  const digits = readSlipCode(typed);
  if (digits === undefined) throw new Refusal('not_found');
  return Buffer.from(await hashSlipCode(digits));
}

/**
 * What a member has agreed to: in their account, and with their address before they had one. They have
 * shown that the address is theirs, or it would not be in their account.
 */
export const ofMember = (memberId: string, email: string | null) => ({
  OR: [{ memberId }, ...(email === null ? [] : [{ newsReader: { email } }])],
});

interface Whose extends Partial<ReturnType<typeof ofMember>> {
  readonly id: string;
  readonly slip?: { readonly codeHash: Uint8Array<ArrayBuffer> };
}

async function mustExist(tx: SystemTransaction, where: Whose): Promise<void> {
  const found = await tx.consent.findFirst({ where, select: { id: true } });
  if (!found) throw new Refusal('not_found');
}
