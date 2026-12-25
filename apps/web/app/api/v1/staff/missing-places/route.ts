import { listMissingPlaces } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as missing from '../../../../../src/server/missing-places.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listMissingPlaces,
  access: whoMay('add_place'),
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) =>
    missing.listMissingPlaces({ member, session }, query),
});
