import { removeContact } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const DELETE = defineRoute({
  contract: removeContact,
  access: MEMBERS,
  rateLimit: perHour(60),
  handler: async ({ params, viewer: member, session }) => {
    await accounts.removeContact({ member, session }, params.kind);
    return {};
  },
});
