import { answerRecognition } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../src/http/rate-limit.ts';
import * as recognitions from '../../../../../../../src/server/recognitions.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: answerRecognition,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ params, body, viewer: member, session }) => {
    await recognitions.answerRecognition({ member, session }, params.id, body);
    return {};
  },
});
