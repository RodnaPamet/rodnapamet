import { getHealth } from '@rodnapamet/contracts';
import { WATCHERS } from '../../../../src/http/access.ts';
import { defineRoute } from '../../../../src/server/route.ts';
import { VERSION } from '../../../../src/server/version.ts';

export const GET = defineRoute({
  contract: getHealth,
  access: WATCHERS,
  rateLimit: { unlimited: 'Asked every few seconds, and answered without any work.' },
  handler: () => ({ status: 'ok' as const, version: VERSION }),
});
