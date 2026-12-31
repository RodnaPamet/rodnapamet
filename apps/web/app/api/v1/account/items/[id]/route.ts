import { openOwnItem } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: openOwnItem,
  access: MEMBERS,
  // The page asks again and again while files are being looked at.
  rateLimit: perHour(3000),
  handler: ({ params, viewer }) => archive.openOwnItem(viewer, params.id),
});
