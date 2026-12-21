import { getReadiness, Refusal } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { isReady } from '../../../../src/server/ready.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: getReadiness,
  access: EVERYONE,
  rateLimit: { unlimited: 'Must answer when the database, which counts requests, is down.' },
  handler: async () => {
    if (!(await isReady())) throw new Refusal('unavailable');
    return { status: 'ready' as const };
  },
});
