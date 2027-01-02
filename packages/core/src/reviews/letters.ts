import { requestNumber } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import { dayIn, minuteIn } from '../accounts/day.ts';
import type { RequestDesk } from '../data-requests/letters.ts';
import { fill } from '../fill.ts';

/** The team reads Bulgarian. */
const { subject, text } = bg.seal;

/** Tells our mailbox at once that one of us has sealed something, because the police have to hear of it. */
export async function handOverSeal(
  id: string,
  { database, post, clock, teamMailbox }: Omit<RequestDesk, 'linkSecret' | 'siteUrl'>,
): Promise<void> {
  const seal = await database.withSystem('Read when something was sealed', (tx) =>
    tx.itemSeal.findUnique({
      where: { itemId: id, handedOverAt: null },
      select: { sealedAt: true, keepUntil: true },
    }),
  );
  if (!seal) return;
  const words = {
    ...{ item: id, number: requestNumber(id) },
    ...{ moment: minuteIn('bg', seal.sealedAt), day: dayIn('bg', seal.keepUntil) },
  };
  const result = await post.send({
    ...{ id: `${id}.seal`, to: teamMailbox },
    ...{ subject: fill(subject, words), text: fill(text, words) },
  });
  if (result === 'refused') throw new Error('The mailbox of the team does not exist.');
  await database.withSystem('Note that our mailbox was told of a seal', (tx) =>
    tx.itemSeal.updateMany({ where: { itemId: id }, data: { handedOverAt: clock.now() } }),
  );
}
