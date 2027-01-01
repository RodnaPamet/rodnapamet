import { keepTranscript, openTranscript } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: openTranscript,
  access: whoMay('contribute'),
  rateLimit: perHour(600),
  handler: async ({ params: { id, file }, viewer }) => ({
    text: await archive.openTranscript(viewer, { item: id, file }),
  }),
});

/** The page keeps what somebody types a moment after they stop. */
export const PUT = defineRoute({
  contract: keepTranscript,
  access: whoMay('contribute'),
  rateLimit: perHour(1500),
  // Each letter of ours is two bytes, and nobody can send more letters than the contract allows.
  maxBytes: 1_500_000,
  handler: async ({ params: { id, file }, body, viewer }) => {
    await archive.keepTranscript(viewer, { item: id, file }, body.text);
    return {};
  },
});
