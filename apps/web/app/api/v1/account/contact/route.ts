import { changeContact } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const PUT = defineRoute({
  contract: changeContact,
  access: MEMBERS,
  rateLimit: perHour(60),
  isSecret: true,
  handler: async ({ body, viewer: member, session }) => {
    await accounts.changeContact({ member, session }, body);
    return {};
  },
});
