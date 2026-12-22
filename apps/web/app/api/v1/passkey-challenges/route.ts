import { askPasskey } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: askPasskey,
  access: EVERYONE,
  rateLimit: perHour(60),
  handler: () => accounts.askPasskey(),
});
