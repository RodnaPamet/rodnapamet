import { askForNewPassword } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import { wishForPassword } from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: askForNewPassword,
  access: EVERYONE,
  rateLimit: perHour(20),
  // Each one is a letter to somebody who may not have asked for it.
  rateLimitFor: { limit: perHour(5), free: 2, what: ({ body }) => body.email },
  isSecret: true,
  handler: async ({ body }) => {
    await wishForPassword(body);
    return { id: body.id };
  },
});
