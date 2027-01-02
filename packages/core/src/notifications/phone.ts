import type { PushPhone } from '@rodnapamet/contracts';
import type { Database, SignedIn } from '@rodnapamet/db';
import type { Clock } from '../clock.ts';

/**
 * Remembers on which telephone somebody is signed in, so that we can tell them something there. It goes with the
 * session. A telephone that changes hands keeps its token, so whoever signed in on it last is the one who hears from us.
 */
export const rememberPhone = (
  { member, session }: SignedIn,
  { platform, token }: PushPhone,
  { database, clock }: { readonly database: Pick<Database, 'withSystem'>; readonly clock: Clock },
): Promise<void> =>
  database.withSystem('Remember a telephone for messages', async (tx) => {
    const sessionId = session;
    await tx.pushDevice.deleteMany({ where: { OR: [{ token }, { sessionId }] } });
    await tx.pushDevice.createMany({
      data: { ...{ sessionId, memberId: member.id }, platform, token, addedAt: clock.now() },
      // The app can ask twice at once.
      skipDuplicates: true,
    });
  });
