import { goToProvider } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: goToProvider,
  access: EVERYONE,
  rateLimit: perHour(20),
  isSecret: true,
  handler: ({ body, browser }) => {
    const { address, ticket } = accounts.goToProvider(body);
    browser.giveTicket(ticket);
    return { address };
  },
});
