import { listOwnStewardships } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as stewards from '../../../../../src/server/stewards.ts';

export const GET = defineRoute({
  contract: listOwnStewardships,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ viewer, standing }) => stewards.listOwnStewardships(viewer, standing),
});
