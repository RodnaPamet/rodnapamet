import { approveRecovery } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as recoveries from '../../../../../../../src/server/recoveries.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: approveRecovery,
  access: whoMay('recover_account'),
  rateLimit: perHour(30),
  handler: async ({ params, body, viewer: member, session }) => {
    await recoveries.approveRecovery({ member, session }, params.id, body);
    return {};
  },
});
