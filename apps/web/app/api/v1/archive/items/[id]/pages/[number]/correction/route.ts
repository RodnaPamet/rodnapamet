import { openText } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';
import * as texts from '../../../../../../../../../src/server/texts.ts';

export const GET = defineRoute({
  contract: openText,
  access: whoMay('suggest_correction'),
  rateLimit: perMinute(60),
  handler: ({ params, viewer: member, session }) =>
    texts.openText({ member, session }, { item: params.id, number: params.number }),
});
