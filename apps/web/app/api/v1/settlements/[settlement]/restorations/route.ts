import { restoreVersion } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as corrections from '../../../../../../src/server/corrections.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: restoreVersion,
  access: MEMBERS,
  rateLimit: perHour(60),
  handler: async ({ params, body, viewer: member, session }) => {
    await corrections.restoreVersion({ member, session }, params.settlement, body);
    return {};
  },
});
