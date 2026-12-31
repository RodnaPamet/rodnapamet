import { Refusal, type SlipWithdrawal } from '@rodnapamet/contracts';
import type { SystemTransaction } from '@rodnapamet/db';
import { readSlipCode, type Member } from '@rodnapamet/domain';
import { hashSlipCode } from '../accounts/hash.ts';
import { hold } from '../accounts/own-account.ts';
import { endConsent } from './end.ts';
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
    await endConsent(tx, { consentId, at: clock.now(), way: 'account' });
  });

/** Somebody without an account takes a consent back with the code on their slip. */
export async function takeBackByCode(
  { code, consent: consentId }: SlipWithdrawal,
  { database, clock }: ConsentTools,
): Promise<void> {
  const codeHash = await hashOf(code);
  await database.withSystem('Take back what somebody has agreed to', async (tx) => {
    await mustExist(tx, { id: consentId, slip: { codeHash } });
    await endConsent(tx, { consentId, at: clock.now(), way: 'code' });
  });
}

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

interface Which extends Partial<ReturnType<typeof ofMember>> {
  readonly id: string;
  readonly slip?: { readonly codeHash: Uint8Array<ArrayBuffer> };
}

/** The consent, if it is of whoever wants to take it back. */
export async function mustExist(tx: SystemTransaction, where: Which) {
  const found = await tx.consent.findFirst({ where, select: { memberId: true } });
  if (!found) throw new Refusal('not_found');
  return found;
}
