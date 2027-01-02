import { lookThrough } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as share from '../../../../../src/server/share.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: lookThrough,
  access: MEMBERS,
  rateLimit: perMinute(120),
  handler: ({ params, viewer }) => share.lookThrough(viewer, params.link),
});
