import { visitItem } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../src/http/rate-limit.ts';
import * as share from '../../../../../../../src/server/share.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: visitItem,
  access: EVERYONE,
  // A school shares an address.
  rateLimit: perMinute(120),
  handler: async ({ params, viewer }) => {
    await share.countVisit(viewer, params.id);
    return {};
  },
});
