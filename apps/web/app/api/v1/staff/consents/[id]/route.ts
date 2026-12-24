import { takeBackForCaller } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import { takeBackByTelephone } from '../../../../../../src/server/consents.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const DELETE = defineRoute({
  contract: takeBackForCaller,
  // Who of them may do it depends on whose consent it is, so the use case decides.
  access: MEMBERS,
  rateLimit: perHour(60),
  handler: async ({ params, viewer: member, session }) => {
    await takeBackByTelephone({ member, session }, params.id);
    return {};
  },
});
