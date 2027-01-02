import { listNotifications } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as notifications from '../../../../../src/server/notifications.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listNotifications,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ query, viewer }) => notifications.listNotifications(viewer, query.after),
});
