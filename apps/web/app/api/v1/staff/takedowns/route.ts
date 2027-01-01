import { takeDownItem } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: takeDownItem,
  access: MEMBERS,
  rateLimit: perHour(100),
  handler: async ({ body, viewer: member, session }) => {
    await reviews.takeDown({ member, session }, body);
    return {};
  },
});
