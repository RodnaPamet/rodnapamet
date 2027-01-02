import { orderFiles } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const PUT = defineRoute({
  contract: orderFiles,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ params, body, viewer }) => {
    await archive.orderFiles(viewer, params.id, body.files);
    return {};
  },
});
