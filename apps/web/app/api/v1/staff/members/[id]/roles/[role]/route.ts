import { giveRole, takeRole } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../../src/server/route.ts';
import * as staff from '../../../../../../../../src/server/staff.ts';

export const PUT = defineRoute({
  contract: giveRole,
  access: whoMay('appoint'),
  rateLimit: perHour(30),
  handler: async ({ params: { id, role }, viewer: member, session }) => {
    await staff.giveRole({ member, session }, { memberId: id, role, settlement: null });
    return {};
  },
});

export const DELETE = defineRoute({
  contract: takeRole,
  access: whoMay('appoint'),
  rateLimit: perHour(30),
  handler: async ({ params: { id, role }, viewer: member, session }) => {
    await staff.takeRole({ member, session }, { memberId: id, role, settlement: null });
    return {};
  },
});
