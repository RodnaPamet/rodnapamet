import { endOtherSessions, listSessions, signIn } from '@rodnapamet/contracts';
import { EVERYONE, MEMBERS } from '../../../../src/http/access.ts';
import { perHour, perMinute } from '../../../../src/http/rate-limit.ts';
import * as accounts from '../../../../src/server/accounts.ts';
import { defineRoute } from '../../../../src/server/route.ts';

export const POST = defineRoute({
  contract: signIn,
  access: EVERYONE,
  rateLimit: perHour(60),
  // Counts the right password too, so the answer after the last try tells nothing about the account.
  rateLimitFor: {
    limit: perHour(100),
    free: 10,
    what: ({ body }) => body.email,
    countsKnownBrowsersApart: true,
  },
  isSecret: true,
  handler: async ({ body, browser, session }) => {
    browser.keep(await accounts.signIn(body, { kind: 'web', name: browser.name, session }));
    browser.remember(body.email);
    return {};
  },
});

export const GET = defineRoute({
  contract: listSessions,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ viewer, session }) => {
    const sessions = await accounts.sessionsOf(viewer);
    return {
      sessions: sessions.map(({ createdAt, lastUsedAt, ...each }) => ({
        ...each,
        isCurrent: each.id === session,
        createdAt: createdAt.toISOString(),
        lastUsedAt: lastUsedAt.toISOString(),
      })),
    };
  },
});

export const DELETE = defineRoute({
  contract: endOtherSessions,
  access: MEMBERS,
  rateLimit: perMinute(60),
  handler: async ({ viewer: member, session }) => {
    await accounts.endOtherSessions({ member, session });
    return {};
  },
});
