import { openReceipt } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as reports from '../../../../../src/server/reports.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openReceipt,
  access: EVERYONE,
  rateLimit: perHour(60),
  isSecret: true,
  handler: ({ body }) => reports.openReceipt(body.token),
});
