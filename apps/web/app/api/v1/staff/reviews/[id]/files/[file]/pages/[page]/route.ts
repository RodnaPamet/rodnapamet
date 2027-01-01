import { readReviewedPage } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: readReviewedPage,
  access: MEMBERS,
  rateLimit: perMinute(600),
  handler: ({ params, viewer: member, session }) =>
    reviews.readReviewed({ member, session }, params),
});
