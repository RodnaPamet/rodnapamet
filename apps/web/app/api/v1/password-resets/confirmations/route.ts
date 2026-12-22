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
  handler: async ({ body, browser }) => {
    const { email } = await replacePassword(body);
    // So whoever could not sign in because of the guesses of a stranger now can.
    browser.remember(email);
    return {};
  },
});
