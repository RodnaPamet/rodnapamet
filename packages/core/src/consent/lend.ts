import type { Member } from '@rodnapamet/domain';
import { hashFor, writeSlip } from './give.ts';
import { codeOf, type SlipTools } from './slip.ts';
import { refuseOtherText } from './texts.ts';

/** Somebody without an account wants a member to bring their photographs and documents. */
export interface GiverWish {
  /** The sender chooses it, so that the same request sent twice is one consent. An item names its giver by it. */
  readonly id: string;
  readonly way: 'spoken' | 'signed';
  readonly textVersion: number;
  readonly language: 'bg' | 'en';
}

/**
 * Writes down that somebody gives what is theirs to a member, for the archive. Answers with the code for their slip.
 * They agree once to all that they give. Who they are we do not ask, and that they have agreed is the word of the member.
 */
export async function addGiver(
  { id: takenBy }: Member,
  { id, way, textVersion, language }: GiverWish,
  { database, clock, linkSecret }: SlipTools,
): Promise<string> {
  refuseOtherText('lent', language, textVersion);
  const codeHash = await hashFor(id, linkSecret);
  const slip = await database.withSystem('Write down who gives something for the archive', (tx) =>
    writeSlip(tx, {
      ...{ id, codeHash, language, way, phone: null, takenBy, now: clock.now() },
      consents: [{ id, purpose: 'lent', thingId: null, textVersion }],
    }),
  );
  return codeOf(slip, linkSecret);
}
