import { suggestCorrection } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as corrections from '../../../../../../src/server/corrections.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: suggestCorrection,
  access: whoMay('suggest_correction'),
  rateLimit: perHour(30),
  handler: async ({ params, body, viewer }) => {
    await corrections.suggestCorrection(viewer, params.settlement, body);
    return {};
  },
});
