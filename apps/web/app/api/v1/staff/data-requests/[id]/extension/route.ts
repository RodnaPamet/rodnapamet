import { extendDataRequest } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as desk from '../../../../../../../src/server/request-desk.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: extendDataRequest,
  access: whoMay('answer_request'),
  rateLimit: perHour(30),
  handler: async ({ params, body, viewer: member, session }) => {
    await desk.extendRequest({ member, session }, params.id, body.because);
    return {};
  },
});
