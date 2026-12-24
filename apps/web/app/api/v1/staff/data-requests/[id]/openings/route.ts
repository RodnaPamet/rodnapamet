import { openDataRequest } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as desk from '../../../../../../../src/server/request-desk.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openDataRequest,
  access: whoMay('answer_request'),
  rateLimit: perHour(60),
  // Each opening is written down, so an answer is never given again from memory.
  isSecret: true,
  handler: ({ params, viewer: member, session }) =>
    desk.readRequest({ member, session }, params.id),
});
