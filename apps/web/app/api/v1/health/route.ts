import { getHealth } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../src/http/access.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: getHealth,
  access: EVERYONE,
  rateLimit: { unlimited: 'Asked every few seconds, and answered without any work.' },
  handler: () => ({ status: 'ok' as const }),
});
