import { listTextVersions } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';
import * as texts from '../../../../../../../../../src/server/texts.ts';

export const GET = defineRoute({
  contract: listTextVersions,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ params, query, viewer: member, session }) =>
    texts.listTextVersions({ member, session }, { item: params.id, number: params.number }, query),
});
