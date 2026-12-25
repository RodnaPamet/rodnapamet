import { decideMissingPlace } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as missing from '../../../../../../../src/server/missing-places.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: decideMissingPlace,
  access: whoMay('add_place'),
  rateLimit: perHour(200),
  handler: ({ params, body, viewer: member, session }) =>
    missing.decideMissingPlace({ member, session }, params.id, body),
});
