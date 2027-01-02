import { stopNotifications } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour, perMinute } from '../../../../../src/http/rate-limit.ts';
import * as notifications from '../../../../../src/server/notifications.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: stopNotifications,
  // The link is enough. Nobody has to sign in to have peace.
  access: EVERYONE,
  // The servers of Gmail and the like do this for many people from a few addresses.
  rateLimit: perMinute(300),
  rateLimitFor: { limit: perHour(20), what: ({ query }) => query.token },
  isSecret: true,
  handler: async ({ query }) => {
    await notifications.stopLetters(query.token);
    return {};
  },
});
