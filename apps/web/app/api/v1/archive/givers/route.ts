import { addGiver } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as consents from '../../../../../src/server/consents.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: addGiver,
  access: whoMay('publish_living'),
  rateLimit: perHour(60),
  isSecret: true,
  handler: async ({ body, viewer }) => ({ code: await consents.addGiver(viewer, body) }),
});
