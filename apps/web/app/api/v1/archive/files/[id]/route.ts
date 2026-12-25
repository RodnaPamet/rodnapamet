import { removeFile } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

export const DELETE = defineRoute({
  contract: removeFile,
  access: whoMay('contribute'),
  rateLimit: perHour(1500),
  handler: async ({ params, viewer }) => {
    await archive.removeFile(viewer, params.id);
    return {};
  },
});
