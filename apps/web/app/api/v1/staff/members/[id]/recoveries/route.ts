import { openRecovery } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as recoveries from '../../../../../../../src/server/recoveries.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: openRecovery,
  access: whoMay('recover_account'),
  rateLimit: perHour(30),
  handler: async ({ params, body, viewer: member, session }) => {
    await recoveries.openRecovery({ member, session }, params.id, body);
    return {};
  },
});
