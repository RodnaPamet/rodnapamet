import { listOwnCorrections } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as corrections from '../../../../../src/server/corrections.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listOwnCorrections,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ query, viewer }) => corrections.listOwnCorrections(viewer, query),
});
