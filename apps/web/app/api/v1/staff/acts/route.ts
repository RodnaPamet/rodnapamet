import { listActs } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as staff from '../../../../../src/server/staff.ts';

export const GET = defineRoute({
  contract: listActs,
  access: whoMay('see_audit'),
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) => staff.listActs({ member, session }, query),
});
