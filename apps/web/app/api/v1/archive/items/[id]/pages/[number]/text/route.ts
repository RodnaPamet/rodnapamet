import { readPage } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: readPage,
  access: EVERYONE,
  // A class that leafs through a book together.
  rateLimit: perMinute(600),
  handler: ({ params: { id, number } }) => archive.textOnPage({ item: id, number }),
});
