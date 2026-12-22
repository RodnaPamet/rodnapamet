import { signInWithApp } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perHour } from '../../../../src/http/rate-limit.ts';
import { signIn } from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: signInWithApp,
  access: EVERYONE,
  rateLimit: perHour(60),
  rateLimitFor: { limit: perHour(100), free: 10, what: ({ body }) => body.email },
  isSecret: true,
  handler: async ({ body: { device: name, ...credentials }, session }) => {
    const { token } = await signIn(credentials, { kind: 'app', name, session });
    return { token };
  },
});
