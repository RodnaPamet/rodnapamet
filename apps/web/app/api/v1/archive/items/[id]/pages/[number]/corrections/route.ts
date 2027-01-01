import { correctText } from '@rodnapamet/contracts';
import { whoMay } from '../../../../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../../../../src/http/rate-limit.ts';
import { defineRoute } from '../../../../../../../../../src/server/route.ts';
import * as texts from '../../../../../../../../../src/server/texts.ts';

export const POST = defineRoute({
  contract: correctText,
  access: whoMay('suggest_correction'),
  rateLimit: perHour(120),
  // A whole page in Cyrillic, where a letter takes two bytes.
  maxBytes: 400_000,
  handler: ({ params, body, viewer: member, session }) =>
    texts.correctText({ member, session }, { item: params.id, number: params.number }, body),
});
