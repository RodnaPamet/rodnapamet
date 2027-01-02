import { totalsOfArchive } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as search from '../../../../../src/server/search.ts';

export const GET = defineRoute({
  contract: totalsOfArchive,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: () => search.totalsOfArchive(),
});
