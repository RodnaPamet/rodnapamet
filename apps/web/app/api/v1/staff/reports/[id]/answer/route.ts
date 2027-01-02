import { answerReport } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as desk from '../../../../../../../src/server/report-desk.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: answerReport,
  access: MEMBERS,
  rateLimit: perHour(100),
  handler: async ({ params, body, viewer: member, session }) => {
    await desk.answerReport({ member, session }, params.id, body);
    return {};
  },
});
