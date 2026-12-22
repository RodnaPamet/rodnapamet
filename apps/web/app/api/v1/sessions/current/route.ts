import { signOut } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { perMinute } from '../../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../../src/server/route.ts';

/** Open to everyone, so that whoever was signed out from another device can still leave this one. */
export const DELETE = defineRoute({
  contract: signOut,
  access: EVERYONE,
  rateLimit: perMinute(60),
  handler: async ({ viewer, session, browser }) => {
    if (viewer.kind === 'member' && session) await accounts.signOut({ member: viewer, session });
    browser.forget();
    return {};
  },
});
