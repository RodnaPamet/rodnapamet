import { confirmSignUp } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { openAccount } from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: confirmSignUp,
  access: EVERYONE,
  rateLimit: perHour(30),
  // Whoever has the letter, but not the password, may not try them all.
  rateLimitFor: { limit: perHour(10), what: ({ body }) => body.token },
  isSecret: true,
  handler: async ({ body, browser, session }) => {
    const opened = await openAccount(body, { kind: 'web', name: browser.name, session });
    browser.keep(opened.session);
    browser.remember(opened.email);
    return {};
  },
});
