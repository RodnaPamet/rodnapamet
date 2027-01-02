import { takeRecognitionBack } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../../src/http/rate-limit.ts';
import * as recognitions from '../../../../../../../../src/server/recognitions.ts';
import { defineRoute } from '../../../../../../../../src/server/route.ts';

/** Everybody can take their own words back, also who may bring nothing any more. */
export const DELETE = defineRoute({
  contract: takeRecognitionBack,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ params, viewer: member, session }) => {
    await recognitions.takeRecognitionBack(
      { member, session },
      { item: params.id, id: params.recognition },
    );
    return {};
  },
});
