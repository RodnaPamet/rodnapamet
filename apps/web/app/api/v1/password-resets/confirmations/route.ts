import { setNewPassword } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { replacePassword } from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: setNewPassword,
  access: EVERYONE,
  rateLimit: perHour(30),
  rateLimitFor: { limit: perHour(10), what: ({ body }) => body.token },
  isSecret: true,
  // Signs nobody in: the next step is to sign in with the new password.
  handler: async ({ body }) => {
    await replacePassword(body);
    return {};
  },
});
