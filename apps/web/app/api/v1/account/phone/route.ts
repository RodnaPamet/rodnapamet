import { registerPhone } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as notifications from '../../../../../src/server/notifications.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const PUT = defineRoute({
  contract: registerPhone,
  access: MEMBERS,
  rateLimit: perMinute(10),
  isSecret: true,
  handler: async ({ body, viewer: member, session }) => {
    await notifications.rememberPhone({ member, session }, body);
    return {};
  },
});
