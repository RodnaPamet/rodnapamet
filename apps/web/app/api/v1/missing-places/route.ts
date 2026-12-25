import { tellOfMissingPlace } from '@rodnapamet/contracts';
import { whoMay } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import * as missing from '../../../../src/server/missing-places.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: tellOfMissingPlace,
  access: whoMay('suggest_correction'),
  rateLimit: perHour(30),
  handler: async ({ body, viewer }) => {
    await missing.tellOfMissingPlace(viewer, body);
    return {};
  },
});
