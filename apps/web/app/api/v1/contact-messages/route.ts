import { sendContactMessage } from '@rodnapamet/contracts';
import { receiveContactMessage } from '@rodnapamet/core/contact';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perDay, perHour } from '../../../../src/http/rate-limit.ts';
import { openedDatabase } from '../../../../src/server/database.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: sendContactMessage,
  access: EVERYONE,
  rateLimit: perHour(5),
  // More than anybody could answer in a day. The page also shows our address, which has no such end.
  rateLimitForAll: perDay(200),
  handler: async ({ viewer, body }) => {
    await receiveContactMessage(openedDatabase(), viewer, body);
    return { id: body.id };
  },
});
