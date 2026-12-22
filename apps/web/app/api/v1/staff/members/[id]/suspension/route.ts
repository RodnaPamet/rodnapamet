import { liftSuspension, suspendMember } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';
import * as staff from '../../../../../../../src/server/staff.ts';

export const POST = defineRoute({
  contract: suspendMember,
  access: whoMay('suspend_member'),
  rateLimit: perHour(30),
  handler: async ({ params, body, viewer: member, session }) => {
    await staff.suspendMember({ member, session }, params.id, body);
    return {};
  },
});

export const DELETE = defineRoute({
  contract: liftSuspension,
  access: whoMay('suspend_member'),
  rateLimit: perHour(30),
  handler: async ({ params, viewer: member, session }) => {
    await staff.liftSuspension({ member, session }, params.id);
    return {};
  },
});
