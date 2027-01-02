import { openDeath } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openDeath,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: ({ params, viewer: member, session }) =>
    reviews.openDeath({ member, session }, params.id),
});
