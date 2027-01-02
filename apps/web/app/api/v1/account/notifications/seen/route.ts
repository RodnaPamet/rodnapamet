import { seeNotifications } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../src/http/rate-limit.ts';
import * as notifications from '../../../../../../src/server/notifications.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const PUT = defineRoute({
  contract: seeNotifications,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ body, viewer }) => {
    await notifications.haveSeen(viewer, body.last);
    return {};
  },
});
