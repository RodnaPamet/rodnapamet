import { openRecognition } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as recognitions from '../../../../../../../src/server/recognitions.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openRecognition,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: ({ params, viewer: member, session }) =>
    recognitions.openRecognition({ member, session }, params.id),
});
