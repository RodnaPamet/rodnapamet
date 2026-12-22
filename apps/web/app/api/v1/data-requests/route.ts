import { sendDataRequest } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perDay, perHour } from '../../../../src/http/rate-limit.ts';
import { receiveRequest } from '../../../../src/server/data-requests.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: sendDataRequest,
  access: EVERYONE,
  rateLimit: perHour(5),
  // Each one is a letter to somebody who may not have asked for it.
  rateLimitFor: { limit: perHour(5), free: 2, what: ({ body }) => body.email },
  // The page also shows our address, which has no such end.
  rateLimitForAll: { limit: perDay(200), free: 50 },
  handler: async ({ viewer, body }) => {
    await receiveRequest(viewer, body);
    return { id: body.id };
  },
});
