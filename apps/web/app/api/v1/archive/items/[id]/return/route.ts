import { takeItemBack } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: takeItemBack,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: async ({ params, viewer }) => {
    await archive.takeItemBack(viewer, params.id);
    return {};
  },
});
