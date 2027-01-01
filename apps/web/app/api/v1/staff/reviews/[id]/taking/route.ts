import { giveBackReview, takeReview } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: takeReview,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: ({ params, viewer: member, session }) =>
    reviews.takeReview({ member, session }, params.id),
});

export const DELETE = defineRoute({
  contract: giveBackReview,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: async ({ params, viewer: member, session }) => {
    await reviews.giveBackReview({ member, session }, params.id);
    return {};
  },
});
