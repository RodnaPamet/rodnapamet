import { hideStewardName } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';
import * as stewards from '../../../../../../../src/server/stewards.ts';

export const DELETE = defineRoute({
  contract: hideStewardName,
  access: MEMBERS,
  rateLimit: perHour(30),
  handler: async ({ params, viewer }) => {
    await stewards.hideName(viewer, params.id);
    return {};
  },
});
