import { openSlip } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import * as consents from '../../../../src/server/consents.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openSlip,
  access: EVERYONE,
  rateLimit: perHour(20),
  // Whoever tries codes from many places gets a task for each try, and finds nothing in years. It never
  // shuts anybody out for long who has a slip in their hand.
  rateLimitForAll: { limit: perHour(600), free: 60 },
  isSecret: true,
  handler: ({ body }) => consents.openSlip(body.code),
});
