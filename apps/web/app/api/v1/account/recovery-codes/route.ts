import { renewRecoveryCodes } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: renewRecoveryCodes,
  access: MEMBERS,
  rateLimit: perHour(20),
  isSecret: true,
  handler: ({ viewer: member, session }) => accounts.renewRecoveryCodes({ member, session }),
});
