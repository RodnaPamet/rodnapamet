import { takeBackWithSlip } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { takeBackByCode } from '../../../../../src/server/consents.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: takeBackWithSlip,
  access: EVERYONE,
  rateLimit: perHour(20),
  // As for opening a slip, so that nobody can try codes here instead.
  rateLimitForAll: { limit: perHour(600), free: 60 },
  isSecret: true,
  handler: async ({ body }) => {
    await takeBackByCode(body);
    return {};
  },
});
