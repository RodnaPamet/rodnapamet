import { findConsents } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { consentsOfCaller } from '../../../../../src/server/consents.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: findConsents,
  // Who of them may do it depends on whose consent it is, so the use case decides.
  access: MEMBERS,
  // Enough for a day of calls, and too little to try codes or addresses.
  rateLimit: perHour(30),
  // Each search is written down, so an answer is never given again from memory.
  isSecret: true,
  handler: async ({ body, viewer: member, session }) => ({
    consents: await consentsOfCaller({ member, session }, body),
  }),
});
