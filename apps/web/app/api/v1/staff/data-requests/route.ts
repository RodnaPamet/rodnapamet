import { listDataRequests } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as desk from '../../../../../src/server/request-desk.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listDataRequests,
  access: whoMay('answer_request'),
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) => desk.listRequests({ member, session }, query),
});
