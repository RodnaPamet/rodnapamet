import { fileHasArrived } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: fileHasArrived,
  access: whoMay('contribute'),
  rateLimit: perHour(1500),
  handler: ({ params, viewer }) => archive.fileHasArrived(viewer, params.id),
});
