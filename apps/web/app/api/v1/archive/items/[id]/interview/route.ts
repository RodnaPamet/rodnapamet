import { keepInterview } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

/** The page keeps what somebody types a moment after they stop. */
export const PUT = defineRoute({
  contract: keepInterview,
  access: whoMay('contribute'),
  rateLimit: perHour(1500),
  handler: async ({ params, body, viewer }) => {
    await archive.keepInterview(viewer, params.id, body);
    return {};
  },
});
