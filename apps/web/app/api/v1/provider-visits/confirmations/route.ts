import { signInWithProvider } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: signInWithProvider,
  access: EVERYONE,
  rateLimit: perHour(20),
  isSecret: true,
  handler: async ({ body, browser, session: earlier }) => {
    const device = { kind: 'web', name: browser.name, session: earlier } as const;
    const { letter, session } = await accounts.signInWithProvider(body, browser.ticket, device);
    if (session) browser.keep(session);
    return { letter };
  },
});
