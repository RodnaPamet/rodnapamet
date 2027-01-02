import { openLink } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import * as share from '../../../../src/server/share.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openLink,
  access: MEMBERS,
  rateLimit: perHour(60),
  handler: ({ body, viewer }) => share.openLink(viewer, body.token),
});
