import { askForAddresses } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: askForAddresses,
  access: whoMay('contribute'),
  rateLimit: perHour(3000),
  // Whoever has such an address can write to it, and it works only for an hour.
  isSecret: true,
  handler: async ({ params, body, viewer }) => ({
    addresses: await archive.askForAddresses(viewer, params.id, body.parts),
  }),
});
