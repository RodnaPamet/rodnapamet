import { removePasskey } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const DELETE = defineRoute({
  contract: removePasskey,
  access: MEMBERS,
  rateLimit: perHour(60),
  handler: async ({ viewer: member, session, params }) => {
    await accounts.removePasskey({ member, session }, params.id);
    return {};
  },
});
