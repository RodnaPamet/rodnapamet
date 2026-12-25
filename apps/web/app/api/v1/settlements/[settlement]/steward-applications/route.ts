import { applyForStewardship } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';
import * as stewards from '../../../../../../src/server/stewards.ts';

export const POST = defineRoute({
  contract: applyForStewardship,
  access: whoMay('become_steward'),
  rateLimit: perHour(10),
  handler: async ({ params, body, viewer }) => {
    await stewards.applyForStewardship(viewer, params.settlement, body);
    return {};
  },
});
