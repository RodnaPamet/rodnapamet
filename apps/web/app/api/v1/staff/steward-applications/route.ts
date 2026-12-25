import { listStewardApplications } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as stewards from '../../../../../src/server/stewards.ts';

export const GET = defineRoute({
  contract: listStewardApplications,
  access: whoMay('appoint_steward'),
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) =>
    stewards.listApplications({ member, session }, query),
});
