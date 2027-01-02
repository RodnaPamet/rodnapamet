import { listLinks, shareItem } from '@rodnapamet/contracts';
import { MEMBERS, whoMay } from '../../../../../../../src/http/access.ts';
import { perHour, perMinute } from '../../../../../../../src/http/rate-limit.ts';
import * as share from '../../../../../../../src/server/share.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: listLinks,
  access: MEMBERS,
  rateLimit: perMinute(120),
  handler: ({ params, viewer }) => share.listLinks(viewer, params.id),
});

export const POST = defineRoute({
  contract: shareItem,
  access: whoMay('contribute'),
  rateLimit: perHour(60),
  isSecret: true,
  handler: ({ params, viewer }) => share.shareItem(viewer, params.id),
});
