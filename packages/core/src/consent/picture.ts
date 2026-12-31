import { randomUUID } from 'node:crypto';
import { Refusal } from '@rodnapamet/contracts';
import type { SystemTransaction } from '@rodnapamet/db';
import { MOST_CONSENTS, PICTURED, type ConsentGiven, type Member } from '@rodnapamet/domain';
import { hold } from '../accounts/own-account.ts';
import { whyNot } from '../archive/move.ts';
import { hashFor, writeSlip } from './give.ts';
import { codeOf, type SlipTools } from './slip.ts';
import { refuseOtherText } from './texts.ts';

/** Somebody who can be recognised in a photograph agrees that everybody sees it. */
export interface PictureWish {
  /** The item with the photograph. */
  readonly item: string;
  /** The sender chooses it, so that the same request sent twice is one consent. */
  readonly id: string;
  /** "tap": the contributor says it of themselves. Otherwise somebody else has said it to them, or has signed it. */
  readonly way: ConsentGiven;
  readonly textVersion: number;
  readonly language: 'bg' | 'en';
}

/**
 * Writes down that somebody agrees to a photograph that is still a draft. Answers with the code for the slip of whoever
 * has said it to the contributor. That they have really said it is the word of the contributor.
 */
export async function agreeToPicture(
  { id: memberId }: Member,
  { item, id, way, textVersion, language }: PictureWish,
  { database, clock, linkSecret }: SlipTools,
): Promise<string | null> {
  refuseOtherText('photo', language, textVersion);
  const said = { purpose: 'photo', thingId: item, textVersion } as const;
  const codeHash = way === 'tap' ? null : await hashFor(id, linkSecret);
  const slip = await database.withSystem('Write down who agrees to a photograph', async (tx) => {
    const now = clock.now();
    // Before the item, as everywhere: whoever leaves us takes their consents and their items along.
    if (codeHash === null) await hold(tx, memberId);
    await holdDraft(tx, { item, memberId, now });
    const made =
      codeHash === null
        ? await writeTap(tx, { ...said, id, memberId, language, way: 'tap', givenAt: now })
        : await writeSlip(tx, {
            ...{ id, codeHash, language, phone: null, now },
            ...{ way: way === 'signed' ? way : 'spoken', takenBy: memberId },
            consents: [{ ...said, id: randomUUID() }],
          });
    // Together with those that have ended.
    if ((await tx.consent.count({ where: { thingId: item } })) > MOST_CONSENTS)
      throw new Refusal('rate_limited');
    return made;
  });
  return slip && codeOf(slip, linkSecret);
}

/** Nobody sends or changes the draft until we have finished. */
async function holdDraft(
  tx: SystemTransaction,
  { item, memberId, now }: { readonly item: string; readonly memberId: string; readonly now: Date },
): Promise<void> {
  const own = { id: item, memberId, kind: { in: [...PICTURED] } };
  const { count } = await tx.archiveItem.updateMany({
    where: { ...own, state: 'draft' },
    data: { changedAt: now },
  });
  if (count === 0) throw await whyNot(tx, own);
}

interface Tap {
  readonly id: string;
  readonly memberId: string;
  readonly purpose: 'photo';
  readonly thingId: string;
  readonly textVersion: number;
  readonly language: 'bg' | 'en';
  readonly way: 'tap';
  readonly givenAt: Date;
}

async function writeTap(tx: SystemTransaction, tap: Tap): Promise<null> {
  const { count } = await tx.consent.createMany({ data: tap, skipDuplicates: true });
  if (count === 1) return null;
  const { id, memberId, purpose, thingId } = tap;
  // The id comes from outside. If it belongs to another consent, that one stays as it is.
  if ((await tx.consent.count({ where: { id, memberId, purpose, thingId } })) === 0)
    throw new Refusal('conflict');
  return null;
}
