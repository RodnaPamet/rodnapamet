import { signInWithCode } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: signInWithCode,
  access: EVERYONE,
  // The database counts the tries of each code.
  rateLimit: perHour(60),
  isSecret: true,
  handler: async ({ body, browser, session }) => {
    const device = { kind: 'web', name: browser.name, session } as const;
    const opened = await accounts.signInWithCode(body, device);
    browser.keep(opened.session);
    browser.remember(opened.phone);
    return {};
  },
});
