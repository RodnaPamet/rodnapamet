import { askForCode } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perDay, perHour } from '../../../../src/http/rate-limit.ts';
import { wishForCode } from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: askForCode,
  access: EVERYONE,
  rateLimit: perHour(20),
  // Each one wakes a telephone, perhaps of somebody who did not ask for it. So none comes for nothing.
  rateLimitFor: {
    limit: perDay(5),
    free: 0,
    what: ({ body }) => body.phone,
    countsKnownBrowsersApart: true,
  },
  // Each one also costs money, and gives whoever guesses a few tries more.
  rateLimitForAll: { limit: perHour(60) },
  isSecret: true,
  handler: async ({ body }) => {
    await wishForCode(body);
    return { id: body.id };
  },
});
