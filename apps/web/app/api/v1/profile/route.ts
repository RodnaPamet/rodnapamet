import { fillInProfile, getProfile } from '@rodnapamet/contracts';
import { MEMBERS } from '../../../../src/http/access.ts';
import { perMinute } from '../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: getProfile,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ viewer: member, session, standing }) => ({
    ...(await accounts.profileOf({ member, session })),
    roles: [...new Set(standing.roles)],
  }),
});

export const POST = defineRoute({
  contract: fillInProfile,
  access: MEMBERS,
  rateLimit: perMinute(20),
  handler: async ({ viewer, body, browser }) => {
    const told = await accounts.fillInProfile(viewer, body);
    if (told.outcome === 'too_young' && !told.leavesAt) browser.forget();
    return told;
  },
});
