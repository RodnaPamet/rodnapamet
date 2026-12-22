import { Refusal } from '@rodnapamet/contracts';
import { emit, type Database, type SystemTransaction } from '@rodnapamet/db';
import { VISITOR } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { idInLink, type LinkPurpose } from './tokens.ts';

/** How long the link in a letter works. The letters say it too. */
export const LINK_HOURS: Readonly<Record<LinkPurpose, number>> = {
  new_account: 24,
  new_password: 1,
};
const HOUR = 3_600_000;

export interface AccountTools {
  readonly database: Pick<Database, 'withViewer' | 'withSystem'>;
  readonly clock: Clock;
  /** Signs the links in our letters. */
  readonly linkSecret: string;
}

export interface AddressToProve {
  readonly id: string;
  readonly purpose: LinkPurpose;
  readonly email: string;
  readonly language: 'bg' | 'en';
  readonly passwordHash?: string;
}

/**
 * Keeps what somebody wants, and nothing else. Whether the address has an account is found out by the
 * worker and told only in a letter to that address, so neither our answer nor its time gives it away.
 */
export const askForProof = (
  address: AddressToProve,
  { database, clock }: AccountTools,
): Promise<void> =>
  database.withViewer(VISITOR, async (tx) => {
    const { count } = await tx.addressProof.createMany({
      data: { ...address, createdAt: clock.now() },
      skipDuplicates: true,
    });
    if (count > 0) await emit(tx, { name: 'address_proof.asked', about: address.id });
  });

/** What was asked for with the letter that has this link. A link that is too old is like none. */
export async function openLink(
  purpose: LinkPurpose,
  token: string,
  { database, clock, linkSecret }: AccountTools,
) {
  const id = idInLink(linkSecret, purpose, token);
  if (id === undefined) throw new Refusal('not_found');
  const since = new Date(clock.now().getTime() - LINK_HOURS[purpose] * HOUR);
  const proof = await database.withSystem('Look up what a link is for', (tx) =>
    tx.addressProof.findUnique({ where: { id, purpose, createdAt: { gt: since } } }),
  );
  if (!proof) throw new Refusal('not_found');
  return proof;
}

/** Every link works once, also when it is used twice in the same moment. */
export async function useUp(tx: SystemTransaction, id: string): Promise<void> {
  const { count } = await tx.addressProof.deleteMany({ where: { id } });
  if (count === 0) throw new Refusal('not_found');
}
