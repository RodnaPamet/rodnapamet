import { beginItem } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: beginItem,
  access: whoMay('contribute'),
  // Somebody who brings the photographs of a whole house, one by one.
  rateLimit: perHour(200),
  handler: ({ body, viewer }) => archive.beginItem(viewer, body.kind),
});
