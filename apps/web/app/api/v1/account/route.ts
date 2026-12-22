import { getAccount } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../src/http/access.ts';
import { perMinute } from '../../../../src/http/rate-limit.ts';
import { accountOf } from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: getAccount,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ viewer: member, session }) => accountOf({ member, session }),
});
