import { listOwnRecognitions, recogniseSomebody } from '@rodnapamet/contracts';
import { MEMBERS, whoMay } from '../../../../../../../src/http/access.ts';
import { perHour, perMinute } from '../../../../../../../src/http/rate-limit.ts';
import * as recognitions from '../../../../../../../src/server/recognitions.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listOwnRecognitions,
  access: MEMBERS,
  rateLimit: perMinute(120),
  handler: ({ params, viewer: member, session }) =>
    recognitions.listOwnRecognitions({ member, session }, params.id),
});

export const POST = defineRoute({
  contract: recogniseSomebody,
  access: whoMay('suggest_correction'),
  rateLimit: perHour(60),
  handler: async ({ params, body, viewer: member, session }) => {
    await recognitions.recogniseSomebody({ member, session }, params.id, body);
    return {};
  },
});
