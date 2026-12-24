import { Refusal, type AccountCopy } from '@rodnapamet/contracts';
import { copyOf, type Database, type SignedIn } from '@rodnapamet/db';
import { sectionsOf } from '../accounts/copy.ts';
import { begin, isOver } from '../accounts/departure.ts';
import { hold } from '../accounts/own-account.ts';
import { writeDown } from '../audit.ts';
import type { Clock } from '../clock.ts';
import { mustAnswer, openRequest } from './answer.ts';

export interface HeirsTools {
  readonly database: Pick<Database, 'withSystem' | 'withViewer'>;
  readonly clock: Clock;
}

/**
 * Somebody of our team has seen proof that a member has died. The member hears of it and has two weeks to
 * say that it is not so, because a proof can be false. If nobody objects, the account goes once the request
 * is answered. Reporting it again, also with the request of another heir, does not begin the time anew.
 * Answers until when the member can object.
 */
export async function reportDeath(
  staff: SignedIn,
  requestId: string,
  memberId: string,
  { database, clock }: HeirsTools,
): Promise<Date> {
  const now = clock.now();
  return database.withSystem('Note that a member has died', async (tx) => {
    await mustAnswer(tx, staff, now);
    await hold(tx, memberId);
    mustBeAboutDeceased(await openRequest(tx, requestId));
    // They wanted to go themselves. Now the family has to have time for its copy.
    await tx.departure.deleteMany({ where: { memberId, requestId: null } });
    await begin(tx, { memberId, requestId }, now);
    const { dueAt } = await tx.departure.findUniqueOrThrow({ where: { memberId } });
    // Last, and before the rest is kept: what cannot be written down does not happen.
    await writeDown(database, staff.member, {
      action: 'death_reported',
      to: memberId,
      request: requestId,
    });
    return dueAt;
  });
}

/**
 * What the family of a member who has died gets: what the member's own copy has, without messages, ways to
 * sign in and whatever may be about others. Only after the two weeks in which the member could object.
 */
export async function copyForHeirs(
  staff: SignedIn,
  requestId: string,
  memberId: string,
  { database, clock }: HeirsTools,
): Promise<AccountCopy> {
  const now = clock.now();
  const { tables, language } = await database.withSystem(
    'Make a copy for the family of a member who has died',
    async (tx) => {
      await mustAnswer(tx, staff, now);
      const held = await hold(tx, memberId);
      const asked = await openRequest(tx, requestId);
      mustBeAboutDeceased(asked);
      const reported = { ...isOver(now), memberId, requestId: { not: null } };
      const isUndisputed = (await tx.departure.count({ where: reported })) > 0;
      if (asked.wish !== 'copy' || !isUndisputed) throw new Refusal('conflict');
      return { tables: await copyOf(tx, held, 'heirs'), language: asked.language };
    },
  );
  await writeDown(database, staff.member, {
    action: 'copy_for_heirs',
    to: memberId,
    request: requestId,
  });
  return { madeAt: now.toISOString(), sections: sectionsOf(tables, language) };
}

function mustBeAboutDeceased({ subject, closedAt }: { subject: string; closedAt: Date | null }) {
  if (subject !== 'deceased' || closedAt) throw new Refusal('conflict');
}
