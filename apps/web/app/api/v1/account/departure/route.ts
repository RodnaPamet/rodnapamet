import { leave, stay } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: leave,
  access: MEMBERS,
  // Each time somebody changes their mind, a letter goes out.
  rateLimit: perHour(10),
  handler: async ({ viewer: member, session, query }) => {
    await accounts.leave({ member, session }, { itemsStay: query.items === 'stay' });
    return {};
  },
});

export const DELETE = defineRoute({
  contract: stay,
  access: MEMBERS,
  rateLimit: perHour(20),
  handler: async ({ viewer: member, session }) => {
    await accounts.stay({ member, session });
    return {};
  },
});
