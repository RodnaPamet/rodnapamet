import { askToHear, stopHearing } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../../../../src/http/access.ts';
import { perDay } from '../../../../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../../../../src/server/route.ts';

/** An hour of sound keeps a computer of ours busy for about five minutes. */
export const POST = defineRoute({
  contract: askToHear,
  access: whoMay('contribute'),
  rateLimit: perDay(40),
  handler: async ({ params: { id, file }, viewer }) => {
    await archive.askToHear(viewer, { item: id, file });
    return {};
  },
});

export const DELETE = defineRoute({
  contract: stopHearing,
  access: whoMay('contribute'),
  rateLimit: perDay(200),
  handler: async ({ params: { id, file }, viewer }) => {
    await archive.stopHearing(viewer, { item: id, file });
    return {};
  },
});
