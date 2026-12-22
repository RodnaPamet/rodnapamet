import { signInWithMailedCode } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: signInWithMailedCode,
  access: EVERYONE,
  // The database counts the tries of each code.
  rateLimit: perHour(60),
  isSecret: true,
  handler: async ({ body, browser, session }) => {
    const device = { kind: 'web', name: browser.name, session } as const;
    browser.keep(await accounts.signInWithMailedCode(body, device));
    return {};
  },
});
