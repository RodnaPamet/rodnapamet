import { listReports } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as desk from '../../../../../src/server/report-desk.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

/** Who may answer also depends on where the item is from, so the use case decides. */
export const GET = defineRoute({
  contract: listReports,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) => desk.listReports({ member, session }, query),
});
