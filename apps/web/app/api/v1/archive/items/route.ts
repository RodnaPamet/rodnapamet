import { beginItem, searchArchive } from '@rodnapamet/contracts';
import { EVERYONE, whoMay } from '../../../../../src/http/access.ts';
import { perHour, perMinute } from '../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import * as search from '../../../../../src/server/search.ts';

export const GET = defineRoute({
  contract: searchArchive,
  access: EVERYONE,
  // A class that looks for its village together.
  rateLimit: perMinute(120),
  handler: ({ query }) => search.searchArchive(query),
});

export const POST = defineRoute({
  contract: beginItem,
  access: whoMay('contribute'),
  // Somebody who brings the photographs of a whole house, one by one.
  rateLimit: perHour(200),
  handler: ({ body, viewer }) => archive.beginItem(viewer, body),
});
