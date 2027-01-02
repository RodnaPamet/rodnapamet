import { giveSpace } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';
import * as staff from '../../../../../../../src/server/staff.ts';

export const POST = defineRoute({
  contract: giveSpace,
  access: whoMay('give_space'),
  rateLimit: perHour(30),
  handler: async ({ params, body, viewer: member, session }) => ({
    space: await staff.giveSpace({ member, session }, params.id, body),
  }),
});
