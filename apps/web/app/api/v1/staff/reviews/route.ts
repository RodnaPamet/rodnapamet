import { listReviews } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

/** Who may review an item also depends on where it is from, so the use case decides. */
export const GET = defineRoute({
  contract: listReviews,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) => reviews.listReviews({ member, session }, query),
});
