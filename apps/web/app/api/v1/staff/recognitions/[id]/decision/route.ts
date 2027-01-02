import { decideRecognition } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as recognitions from '../../../../../../../src/server/recognitions.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: decideRecognition,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: async ({ params, body, viewer: member, session }) => {
    await recognitions.decideRecognition({ member, session }, params.id, body);
    return {};
  },
});
