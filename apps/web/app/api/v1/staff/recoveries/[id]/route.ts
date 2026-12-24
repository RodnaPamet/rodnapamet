import { dropRecovery } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as recoveries from '../../../../../../src/server/recoveries.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const DELETE = defineRoute({
  contract: dropRecovery,
  access: whoMay('recover_account'),
  rateLimit: perHour(30),
  handler: async ({ params, viewer: member, session }) => {
    await recoveries.dropRecovery({ member, session }, params.id);
    return {};
  },
});
