import { correctAge } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';
import * as staff from '../../../../../../../src/server/staff.ts';

export const POST = defineRoute({
  contract: correctAge,
  access: whoMay('correct_age'),
  rateLimit: perHour(30),
  // The date of birth is not kept, so not even as part of a request that has been answered.
  isSecret: true,
  handler: async ({ params, body, viewer: member, session }) => {
    await staff.correctAge({ member, session }, params.id, body);
    return {};
  },
});
