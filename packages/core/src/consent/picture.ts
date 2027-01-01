import { randomUUID } from 'node:crypto';
import { PICTURED, type ConsentGiven, type Member } from '@rodnapamet/domain';
import { hold } from '../accounts/own-account.ts';
import { holdDraft } from '../archive/move.ts';
import { hashFor, refuseTooMany, writeSlip, writeTap } from './give.ts';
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
    await holdDraft(tx, { id: item, memberId, kind: { in: [...PICTURED] } }, now);
    if (codeHash === null) await writeTap(tx, { ...said, id, memberId, language, givenAt: now });
    const made =
      codeHash &&
      (await writeSlip(tx, {
        ...{ id, codeHash, language, phone: null, now },
        ...{ way: way === 'signed' ? way : 'spoken', takenBy: memberId },
        consents: [{ ...said, id: randomUUID() }],
      }));
    await refuseTooMany(tx, item);
    return made;
  });
  return slip && codeOf(slip, linkSecret);
}
