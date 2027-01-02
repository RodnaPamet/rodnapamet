import { listFigures } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { perMinute } from '../../../../src/http/rate-limit.ts';
import { figuresOfYears } from '../../../../src/server/figures.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listFigures,
  access: EVERYONE,
  rateLimit: perMinute(60),
  keepFor: 60 * 60,
  handler: async () => ({ years: await figuresOfYears() }),
});
