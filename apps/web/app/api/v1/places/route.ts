import { searchPlaces } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perMinute } from '../../../../src/http/rate-limit.ts';
import { placesLike } from '../../../../src/server/places.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: searchPlaces,
  access: EVERYONE,
  // Whoever types asks a few times for each name, and a family or a library shares an address.
  rateLimit: perMinute(120),
  keepFor: 60 * 60,
  handler: async ({ query }) => await placesLike(query.typed),
});
