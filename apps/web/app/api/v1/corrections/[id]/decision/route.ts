import { decideCorrection } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as corrections from '../../../../../../src/server/corrections.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: decideCorrection,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: async ({ params, body, viewer: member, session }) => {
    await corrections.decideCorrection({ member, session }, params.id, body);
    return {};
  },
});
