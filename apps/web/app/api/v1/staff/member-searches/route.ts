import { findMember } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as staff from '../../../../../src/server/staff.ts';

export const POST = defineRoute({
  contract: findMember,
  access: whoMay('see_member'),
  // Enough for a busy hour of letters, and too little for a list of addresses.
  rateLimit: perHour(60),
  // Each search is written down, so an answer is never given again from memory.
  isSecret: true,
  handler: ({ body, viewer: member, session }) => staff.findMember({ member, session }, body),
});
