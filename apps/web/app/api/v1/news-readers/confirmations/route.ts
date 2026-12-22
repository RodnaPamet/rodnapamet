import { joinNews } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { joinReaders } from '../../../../../src/server/consents.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: joinNews,
  access: EVERYONE,
  rateLimit: perHour(30),
  isSecret: true,
  handler: async ({ body }) => {
    await joinReaders(body);
    return {};
  },
});
