import { restoreText } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';
import * as texts from '../../../../../../../../../src/server/texts.ts';

export const POST = defineRoute({
  contract: restoreText,
  access: MEMBERS,
  rateLimit: perHour(60),
  handler: async ({ params, body, viewer: member, session }) => {
    await texts.restoreText({ member, session }, { item: params.id, number: params.number }, body);
    return {};
  },
});
