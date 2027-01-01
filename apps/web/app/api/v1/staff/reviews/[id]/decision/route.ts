import { decideReview } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: decideReview,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: async ({ params, body, viewer: member, session }) => {
    await reviews.decideReview({ member, session }, params.id, body);
    return {};
  },
});
