import { showPage } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: showPage,
  access: EVERYONE,
  // An album has 200 pictures, and a school shares an address.
  rateLimit: perMinute(2000),
  // Shorter than an address works, so that a browser never follows one that has ended.
  keepFor: 4 * 60,
  // The viewers of other libraries show our pictures beside theirs.
  isForOtherSites: true,
  handler: ({ params: { id, ...page } }) => archive.wayToPage({ item: id, ...page }),
});
