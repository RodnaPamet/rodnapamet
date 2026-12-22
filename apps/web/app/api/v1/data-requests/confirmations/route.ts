import { confirmDataRequest } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import { confirmRequest } from '../../../../../src/server/data-requests.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: confirmDataRequest,
  access: EVERYONE,
  rateLimit: perHour(30),
  isSecret: true,
  handler: ({ body }) => confirmRequest(body.token),
});
