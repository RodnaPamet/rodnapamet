import { openMember } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';
import * as staff from '../../../../../../../src/server/staff.ts';

export const POST = defineRoute({
  contract: openMember,
  access: whoMay('see_member'),
  rateLimit: perHour(30),
  // Each opening is written down, so an answer is never given again from memory.
  isSecret: true,
  handler: ({ params, body, viewer: member, session }) =>
    staff.openMember({ member, session }, params.id, body),
});
