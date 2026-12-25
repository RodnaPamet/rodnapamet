import { decideStewardApplication } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';
import * as stewards from '../../../../../../../src/server/stewards.ts';

export const POST = defineRoute({
  contract: decideStewardApplication,
  access: whoMay('appoint_steward'),
  rateLimit: perHour(200),
  handler: async ({ params, body, viewer: member, session }) => {
    await stewards.decideApplication({ member, session }, params.id, body);
    return {};
  },
});
