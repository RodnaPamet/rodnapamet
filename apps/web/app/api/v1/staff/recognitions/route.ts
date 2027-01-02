import { listRecognitionsToDecide } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as recognitions from '../../../../../src/server/recognitions.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

/** Who may decide also depends on where the item is from, so the use case decides. */
export const GET = defineRoute({
  contract: listRecognitionsToDecide,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: ({ query, viewer: member, session }) =>
    recognitions.listRecognitionsToDecide({ member, session }, query),
});
