import { decideTextCorrection } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';
import * as texts from '../../../../../../../src/server/texts.ts';

export const POST = defineRoute({
  contract: decideTextCorrection,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: async ({ params, body, viewer: member, session }) => {
    await texts.decideTextCorrection({ member, session }, params.id, body);
    return {};
  },
});
