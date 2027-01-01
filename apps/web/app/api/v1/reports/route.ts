import { sendReport } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import * as reports from '../../../../src/server/reports.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: sendReport,
  access: EVERYONE,
  rateLimit: perHour(10),
  // One item can have much wrong with it, but not in one hour.
  rateLimitFor: { limit: perHour(20), free: 5, what: ({ body }) => body.item },
  // Somebody who says everywhere that a person is alive empties the archive until we have looked.
  rateLimitForAll: { limit: perHour(100), free: 20 },
  isSecret: true,
  handler: ({ body }) => reports.sendReport(body),
});
