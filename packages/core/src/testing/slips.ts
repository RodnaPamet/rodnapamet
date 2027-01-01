import type { Member } from '@rodnapamet/domain';
import { hashFor, writeSlip } from '../consent/give.ts';
import { codeOf, type SlipTools } from '../consent/slip.ts';

/** What somebody without an account agrees to, in front of a member. */
export interface Heard {
  readonly slipId: string;
  readonly language: 'bg' | 'en';
  readonly way: 'spoken' | 'signed';
  readonly phone: string | null;
  readonly consents: readonly {
    readonly id: string;
    readonly purpose: 'recording' | 'photo';
    readonly thingId: string;
    readonly textVersion: number;
  }[];
}

/** Writes down consents to things that do not have to exist, and answers with the code for the slip. */
export async function recordConsents(
  { id: takenBy }: Member,
  { slipId, ...heard }: Heard,
  { database, clock, linkSecret }: SlipTools,
): Promise<string> {
  const codeHash = await hashFor(slipId, linkSecret);
  const slip = await database.withSystem('Write down consents for a test', (tx) =>
    writeSlip(tx, { ...heard, id: slipId, codeHash, takenBy, now: clock.now() }),
  );
  return codeOf(slip, linkSecret);
}
