import { addAuthenticator, confirmAuthenticator, removeAuthenticator } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: addAuthenticator,
  access: MEMBERS,
  rateLimit: perHour(20),
  isSecret: true,
  handler: ({ viewer: member, session }) => accounts.startApp({ member, session }),
});

export const PUT = defineRoute({
  contract: confirmAuthenticator,
  access: MEMBERS,
  rateLimit: perHour(60),
  isSecret: true,
  handler: ({ body, viewer: member, session }) =>
    accounts.confirmApp({ member, session }, body.code),
});

export const DELETE = defineRoute({
  contract: removeAuthenticator,
  access: MEMBERS,
  rateLimit: perHour(20),
  handler: async ({ viewer: member, session }) => {
    await accounts.removeApp({ member, session });
    return {};
  },
});
