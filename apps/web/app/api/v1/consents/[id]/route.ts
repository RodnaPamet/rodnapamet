import { takeBackConsent } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { takeBackOwn } from '../../../../../src/server/consents.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const DELETE = defineRoute({
  contract: takeBackConsent,
  // Whoever could agree once can always take it back, whatever they may do by now.
  access: MEMBERS,
  rateLimit: perHour(100),
  handler: async ({ viewer, params }) => {
    await takeBackOwn(viewer, params.id);
    return {};
  },
});
