import { listVersions } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../src/http/rate-limit.ts';
import * as corrections from '../../../../../../src/server/corrections.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listVersions,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ params, query, viewer: member, session }) =>
    corrections.listVersions({ member, session }, params.settlement, query),
});
