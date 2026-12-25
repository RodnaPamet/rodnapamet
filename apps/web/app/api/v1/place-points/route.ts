import { listPlacePoints } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perMinute } from '../../../../src/http/rate-limit.ts';
import { pointsIn } from '../../../../src/server/places.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listPlacePoints,
  access: EVERYONE,
  rateLimit: perMinute(20),
  keepFor: 60 * 60,
  handler: async ({ query }) => ({ municipalities: await pointsIn[query.language]() }),
});
