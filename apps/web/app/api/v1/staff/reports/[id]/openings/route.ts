import { openReport } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as desk from '../../../../../../../src/server/report-desk.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openReport,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: ({ params, viewer: member, session }) => desk.readReport({ member, session }, params.id),
});
