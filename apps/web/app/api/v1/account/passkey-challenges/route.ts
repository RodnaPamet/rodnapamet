import { beginPasskey } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: beginPasskey,
  access: MEMBERS,
  rateLimit: perHour(20),
  handler: ({ viewer: member, session }) => accounts.beginPasskey({ member, session }),
});
