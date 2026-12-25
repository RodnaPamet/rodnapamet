import { listOwnMissingPlaces } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as missing from '../../../../../src/server/missing-places.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listOwnMissingPlaces,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ viewer }) => missing.listOwnMissingPlaces(viewer),
});
