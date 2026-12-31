import { sendItem } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: sendItem,
  access: whoMay('contribute'),
  rateLimit: perHour(200),
  handler: async ({ params, viewer }) => {
    await archive.sendItem(viewer, params.id);
    return {};
  },
});
