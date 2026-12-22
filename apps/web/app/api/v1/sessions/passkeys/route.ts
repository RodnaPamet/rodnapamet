import { signInWithPasskey } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: signInWithPasskey,
  access: EVERYONE,
  rateLimit: perHour(60),
  isSecret: true,
  handler: async ({ body, browser, session: before }) => {
    const device = { kind: 'web', name: browser.name, session: before } as const;
    const { session, contacts } = await accounts.signInWithPasskey(body, device);
    browser.keep(session);
    browser.remember(...contacts);
    return {};
  },
});
