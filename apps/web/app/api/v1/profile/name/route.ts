import { changeName } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const PUT = defineRoute({
  contract: changeName,
  access: MEMBERS,
  rateLimit: perMinute(20),
  handler: async ({ viewer, body: { name } }) => {
    await accounts.changeName(viewer, name);
    return {};
  },
});
