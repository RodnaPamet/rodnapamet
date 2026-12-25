import { announceFile } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

/** Enough for a book of 500 pages, also over a line that breaks often. */
export const POST = defineRoute({
  contract: announceFile,
  access: whoMay('contribute'),
  rateLimit: perHour(1500),
  handler: ({ params, body, viewer }) => archive.announceFile(viewer, params.id, body),
});
