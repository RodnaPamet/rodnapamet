import { searchPages } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: searchPages,
  access: EVERYONE,
  // A class that looks through a book together. All its pages are searched each time.
  rateLimit: perMinute(120),
  handler: ({ params: { id }, query: { typed, after = 0 } }) =>
    archive.pagesWith({ item: id, typed, after }),
});
