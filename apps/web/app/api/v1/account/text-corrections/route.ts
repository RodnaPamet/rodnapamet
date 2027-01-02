import { listOwnTextCorrections } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as texts from '../../../../../src/server/texts.ts';

export const GET = defineRoute({
  contract: listOwnTextCorrections,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ query, viewer }) => texts.listOwnTextCorrections(viewer, query),
});
