import { openReview } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: openReview,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ params, viewer: member, session }) =>
    reviews.openReview({ member, session }, params.id),
});
