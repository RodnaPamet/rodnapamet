import { withdrawLink } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../src/http/rate-limit.ts';
import * as share from '../../../../../../../../src/server/share.ts';
import { defineRoute } from '../../../../../../../../src/server/route.ts';

/** Everybody can take a link back, also who may bring nothing any more. */
export const DELETE = defineRoute({
  contract: withdrawLink,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ params, viewer }) => {
    await share.withdrawLink(viewer, params.id, params.link);
    return {};
  },
});
