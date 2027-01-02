import { Refusal, stopNotifications } from '@rodnapamet/contracts';
import type { Database } from '@rodnapamet/db';
import { NOTIFICATION_TOPICS } from '@rodnapamet/domain';
import { idInLink, isStopToken } from '../accounts/tokens.ts';
import { keepWishes } from './wishes.ts';

/** Where a mail program sends its own request when somebody presses "Unsubscribe" in it (RFC 8058). */
export const stopAddress = (siteUrl: string, token: string): string =>
  `${siteUrl}${stopNotifications.path}?token=${token}`;

/**
 * No letters about items and suggestions from now on. Whoever has the letter can do this, without signing in, and as
 * often as they like. Letters about the safety of the account go on.
 */
export async function stopLetters(
  token: string,
  {
    database,
    linkSecret,
  }: { readonly database: Pick<Database, 'withSystem'>; readonly linkSecret: string },
): Promise<void> {
  const memberId = idInLink(token);
  if (!isStopToken(linkSecret, memberId, token)) throw new Refusal('not_found');
  await database.withSystem('Stop the letters to a member', async (tx) => {
    // Whoever has left gets no letters anyway.
    if (!(await tx.member.findUnique({ where: { id: memberId }, select: { id: true } }))) return;
    const wishes = NOTIFICATION_TOPICS.map((topic) => ({
      ...{ topic, channel: 'email' as const },
      pace: 'never' as const,
    }));
    await keepWishes(tx, memberId, wishes);
  });
}
