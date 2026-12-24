import { addPasskey } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: addPasskey,
  access: MEMBERS,
  rateLimit: perHour(20),
  handler: async ({ viewer: member, session, body, browser }) => {
    await accounts.addPasskey({ member, session }, body, browser.name);
    return {};
  },
});
