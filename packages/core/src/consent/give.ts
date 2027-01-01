import { Refusal, type NewConsent } from '@rodnapamet/contracts';
import { emit, type SystemTransaction } from '@rodnapamet/db';
import { MOST_CONSENTS, type Member, type Purpose } from '@rodnapamet/domain';
import { hold } from '../accounts/own-account.ts';
import { hashSlipCode } from '../accounts/hash.ts';
import { slipCodeFor } from '../accounts/tokens.ts';
import type { ConsentTools } from './slip.ts';
import { ofMember } from './take-back.ts';
import { refuseOtherText } from './texts.ts';

/**
 * Writes down that a member agrees. Only what we ask today counts: with an older text they have agreed to
 * something else. If they have agreed to it already, nothing new is written.
 */
export async function agree(
  { id: memberId }: Member,
  { id, purpose, textVersion, language }: NewConsent,
  { database, clock }: ConsentTools,
): Promise<void> {
  refuseOtherText(purpose, language, textVersion);
  await database.withSystem('Write down what a member agrees to', async (tx) => {
    const { email } = await hold(tx, memberId);
    // News go to the address of the account, and this account has none.
    if (email === null) throw new Refusal('conflict');
    const stands = { ...ofMember(memberId, email), purpose, textVersion, withdrawal: null };
    if (await tx.consent.findFirst({ where: stands, select: { id: true } })) return;
    const given = { id, memberId, purpose, textVersion, language, way: 'tap' } as const;
    const { count } = await tx.consent.createMany({
      data: { ...given, givenAt: clock.now() },
      skipDuplicates: true,
    });
    // The id comes from outside. This one belongs to another consent, which stays as it is.
    if (count === 0) throw new Refusal('conflict');
    await tx.newsReader.create({ data: { consentId: id } });
  });
}

interface Tap {
  /** The sender chooses it, so that the same request sent twice is one consent. */
  readonly id: string;
  readonly memberId: string;
  readonly purpose: Purpose;
  readonly thingId: string;
  readonly textVersion: number;
  readonly language: 'bg' | 'en';
  readonly givenAt: Date;
}

/** Writes down what a member agrees to for themselves, about one thing. */
export async function writeTap(tx: SystemTransaction, tap: Tap): Promise<void> {
  const { count } = await tx.consent.createMany({
    data: { ...tap, way: 'tap' },
    skipDuplicates: true,
  });
  if (count === 1) return;
  const { id, memberId, purpose, thingId } = tap;
  // The id comes from outside. If it belongs to another consent, that one stays as it is.
  if ((await tx.consent.count({ where: { id, memberId, purpose, thingId } })) === 0)
    throw new Refusal('conflict');
}

/** What somebody without an account agrees to, in front of a member. */
export interface NewSlip {
  /** The sender chooses it, so that the same request sent twice makes one slip. */
  readonly id: string;
  readonly language: 'bg' | 'en';
  /** They have said it in the recording or to the member, or have signed it on paper. */
  readonly way: 'spoken' | 'signed';
  /** To which the code goes as a text message, if they want that. It is forgotten once it is sent. */
  readonly phone: string | null;
  readonly consents: readonly {
    readonly id: string;
    readonly purpose: Purpose;
    /** Nothing if it is about more than one thing. */
    readonly thingId: string | null;
    readonly textVersion: number;
  }[];
  readonly codeHash: Uint8Array<ArrayBuffer>;
  readonly takenBy: string;
  readonly now: Date;
}

/** What we keep of the code that a slip will have. It takes a while, so it comes before the database is asked. */
export const hashFor = async (slipId: string, linkSecret: string): Promise<Buffer<ArrayBuffer>> =>
  Buffer.from(await hashSlipCode(slipCodeFor(linkSecret, slipId)));

/** A slip with all that somebody agrees to. Answers with the one that is there if the same request has come before. */
export async function writeSlip(
  tx: SystemTransaction,
  { id, codeHash, language, way, phone, takenBy, consents, now }: NewSlip,
): Promise<{ readonly id: string; readonly codeHash: Uint8Array }> {
  const { count } = await tx.consentSlip.createMany({
    data: { id, createdAt: now, codeHash, language, phone },
    skipDuplicates: true,
  });
  if (count === 0) return slipOf(tx, { id, takenBy, consents });
  const given = { slipId: id, language, way, takenBy, givenAt: now };
  const written = await tx.consent.createMany({
    data: consents.map((consent) => ({ ...given, ...consent })),
    skipDuplicates: true,
  });
  if (written.count < consents.length) throw new Refusal('conflict');
  if (phone !== null) await emit(tx, { name: 'consent_slip.made', about: id });
  return { id, codeHash };
}

/** The slip that the same member has made before for the same. Its code is for nobody else. */
async function slipOf(
  tx: SystemTransaction,
  { id, takenBy, consents }: Pick<NewSlip, 'consents' | 'id' | 'takenBy'>,
) {
  const same = consents.map(({ purpose, thingId }) => ({
    consents: { some: { takenBy, purpose, thingId } },
  }));
  const slip = await tx.consentSlip.findUnique({
    where: { id, AND: same },
    select: { id: true, codeHash: true },
  });
  if (!slip) throw new Refusal('conflict');
  return slip;
}

/** Nobody needs so many consents to one item, also together with those that have ended. */
export async function refuseTooMany(tx: SystemTransaction, item: string): Promise<void> {
  if ((await tx.consent.count({ where: { thingId: item } })) > MOST_CONSENTS)
    throw new Refusal('rate_limited');
}
