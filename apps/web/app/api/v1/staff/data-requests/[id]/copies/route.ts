import { copyForHeirs } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as desk from '../../../../../../../src/server/request-desk.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: copyForHeirs,
  access: whoMay('answer_request'),
  rateLimit: perHour(30),
  // Everything that we keep about somebody, and each copy is written down.
  isSecret: true,
  handler: ({ params, body, viewer: member, session }) =>
    desk.copyForHeirs({ member, session }, params.id, body.member),
});
