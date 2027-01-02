import { showSharedPage } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../src/http/rate-limit.ts';
import * as share from '../../../../../../../../../src/server/share.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: showSharedPage,
  access: MEMBERS,
  // An album has 200 pictures.
  rateLimit: perMinute(600),
  // No browser keeps the way: a link that is taken back leads nowhere from that moment.
  handler: ({ params, viewer }) => share.wayToSharedPage(viewer, params),
});
