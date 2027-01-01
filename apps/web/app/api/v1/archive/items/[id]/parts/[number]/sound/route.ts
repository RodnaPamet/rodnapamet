import { playPart } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: playPart,
  access: EVERYONE,
  // A school shares an address, and a player asks again for each part and every few minutes.
  rateLimit: perMinute(300),
  // Shorter than an address works, so that a browser never follows one that has ended.
  keepFor: 4 * 60,
  handler: ({ params: { id, number } }) => archive.wayToSound({ item: id, number }),
});
