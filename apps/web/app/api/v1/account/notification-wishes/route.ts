import { getNotificationWishes, setNotificationWishes } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as notifications from '../../../../../src/server/notifications.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: getNotificationWishes,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ viewer }) => notifications.wishesOf(viewer),
});

export const PUT = defineRoute({
  contract: setNotificationWishes,
  access: MEMBERS,
  rateLimit: perMinute(20),
  handler: async ({ body, viewer }) => {
    await notifications.setWishes(viewer, body);
    return {};
  },
});
