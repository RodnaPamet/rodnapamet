import { askForNews } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import { wishForNews } from '../../../../src/server/consents.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: askForNews,
  access: EVERYONE,
  rateLimit: perHour(20),
  // Each one is a letter to somebody who may not have asked for it.
  rateLimitFor: { limit: perHour(5), free: 2, what: ({ body }) => body.email },
  isSecret: true,
  handler: async ({ body }) => {
    await wishForNews(body);
    return { id: body.id };
  },
});
