import { copyAccount } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: copyAccount,
  access: MEMBERS,
  // It reads from more tables than anything else that a member can ask for.
  rateLimit: perHour(5),
  handler: ({ body, viewer: member, session }) =>
    accounts.copyOwn({ member, session }, body.language),
});
