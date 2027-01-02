import { sealItem } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as reviews from '../../../../../src/server/reviews.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

/** Nobody can undo it, and no hour needs many of them. */
export const POST = defineRoute({
  contract: sealItem,
  access: MEMBERS,
  rateLimit: perHour(10),
  handler: async ({ body, viewer: member, session }) => {
    await reviews.sealItem({ member, session }, body);
    return {};
  },
});
