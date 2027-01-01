import { listTextCorrections } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as texts from '../../../../../src/server/texts.ts';

export const GET = defineRoute({
  contract: listTextCorrections,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) =>
    texts.listTextCorrections({ member, session }, query),
});
