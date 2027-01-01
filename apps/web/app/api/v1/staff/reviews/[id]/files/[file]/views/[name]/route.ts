import { showReviewedFile } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: showReviewedFile,
  access: MEMBERS,
  // A book has hundreds of pages, and whoever reviews it leafs through all of them.
  rateLimit: perMinute(600),
  handler: ({ params, query, viewer: member, session }) =>
    reviews.wayToReviewed({ member, session }, { ...params, ...query }),
});
