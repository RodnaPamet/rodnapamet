import { signInWithCodeInApp } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { signInWithCode } from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: signInWithCodeInApp,
  access: EVERYONE,
  rateLimit: perHour(60),
  isSecret: true,
  handler: async ({ body: { device: name, ...code }, session }) => {
    const opened = await signInWithCode(code, { kind: 'app', name, session });
    return { token: opened.session.token };
  },
});
