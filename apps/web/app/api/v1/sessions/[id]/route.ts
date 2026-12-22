import { endSession } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const DELETE = defineRoute({
  contract: endSession,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ viewer, params }) => {
    await accounts.endSession(viewer, params.id);
    return {};
  },
});
