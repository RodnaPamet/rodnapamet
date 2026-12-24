import { giveConsent, listConsents } from '@rodnapamet/contracts';
import { MEMBERS, whoMay } from '../../../../src/http/access.ts';
import { perHour, perMinute } from '../../../../src/http/rate-limit.ts';
import { agree, consentsOf } from '../../../../src/server/consents.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listConsents,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ viewer }) => ({ consents: await consentsOf(viewer) }),
});

export const POST = defineRoute({
  contract: giveConsent,
  access: whoMay('give_consent'),
  // Every one stays in the record for good, also when it is taken back a minute later.
  rateLimit: perHour(20),
  handler: async ({ viewer, body }) => {
    await agree(viewer, body);
    return {};
  },
});
