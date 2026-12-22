import { askForContactCode } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perDay, perHour } from '../../../../../src/http/rate-limit.ts';
import { wishForContact } from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: askForContactCode,
  access: MEMBERS,
  rateLimit: perHour(20),
  // Not even several members together can keep the telephone or the mailbox of somebody else busy.
  rateLimitFor: {
    limit: perDay(5),
    what: ({ body }) => (body.kind === 'email' ? body.email : body.phone),
  },
  // Text messages cost money, and each code gives whoever guesses a few tries more.
  rateLimitForAll: { limit: perHour(60) },
  isSecret: true,
  handler: async ({ body, viewer: member, session }) => {
    await wishForContact({ member, session }, body);
    return { id: body.id };
  },
});
