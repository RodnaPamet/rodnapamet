import { objectToRecovery } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: objectToRecovery,
  // Whoever can still sign in may do this too, but must not have to.
  access: EVERYONE,
  rateLimit: perHour(30),
  rateLimitFor: { limit: perHour(10), what: ({ body }) => body.token },
  isSecret: true,
  handler: async ({ body }) => {
    await accounts.objectToRecovery(body.token);
    return {};
  },
});
