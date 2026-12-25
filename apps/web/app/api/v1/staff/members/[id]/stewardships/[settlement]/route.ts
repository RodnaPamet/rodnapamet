import { dismissSteward } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../../src/server/route.ts';
import * as stewards from '../../../../../../../../src/server/stewards.ts';

export const DELETE = defineRoute({
  contract: dismissSteward,
  access: whoMay('appoint_steward'),
  rateLimit: perHour(30),
  handler: async ({ params: { id, settlement }, viewer: member, session }) => {
    await stewards.dismissSteward({ member, session }, { memberId: id, settlement });
    return {};
  },
});
