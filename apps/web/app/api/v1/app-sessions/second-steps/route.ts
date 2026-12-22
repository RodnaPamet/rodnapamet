import { finishSignInInApp } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: finishSignInInApp,
  access: EVERYONE,
  rateLimit: perHour(60),
  isSecret: true,
  handler: async ({ body: { device: name, ...step }, session: before }) => {
    const { session } = await accounts.finishSignIn(step, { kind: 'app', name, session: before });
    return { token: session.token };
  },
});
