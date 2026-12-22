import { sendContactMessage } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perDay, perHour } from '../../../../src/http/rate-limit.ts';
import { receiveMessage } from '../../../../src/server/messages.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: sendContactMessage,
  access: EVERYONE,
  rateLimit: perHour(5),
  // More than anybody could answer in a day. The page also shows our address, which has no such end.
  rateLimitForAll: { limit: perDay(200), free: 50 },
  handler: async ({ viewer, body }) => {
    await receiveMessage(viewer, body);
    return { id: body.id };
  },
});
