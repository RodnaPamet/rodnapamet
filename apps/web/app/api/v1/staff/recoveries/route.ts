import { listRecoveries } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as recoveries from '../../../../../src/server/recoveries.ts';

export const GET = defineRoute({
  contract: listRecoveries,
  access: whoMay('recover_account'),
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) =>
    recoveries.listRecoveries({ member, session }, query),
});
