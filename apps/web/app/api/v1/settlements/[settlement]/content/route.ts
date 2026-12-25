import { openPlacePage } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../src/http/rate-limit.ts';
import * as corrections from '../../../../../../src/server/corrections.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: openPlacePage,
  access: whoMay('suggest_correction'),
  rateLimit: perMinute(60),
  handler: ({ params, viewer: member, standing }) =>
    corrections.openPage({ member, standing }, params.settlement),
});
