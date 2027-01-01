import { listTakedowns } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perHour } from '../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listTakedowns,
  access: MEMBERS,
  rateLimit: perHour(600),
  handler: ({ viewer }) => archive.listTakedowns(viewer),
});
