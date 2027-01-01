import { agreeToRecording } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../../../src/http/rate-limit.ts';
import * as consents from '../../../../../../../../../src/server/consents.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: agreeToRecording,
  access: whoMay('publish_living'),
  rateLimit: perHour(120),
  isSecret: true,
  handler: async ({ params: { id: item, speaker }, body, viewer }) => ({
    code: await consents.agreeToRecording(viewer, { item, speaker, ...body }),
  }),
});
