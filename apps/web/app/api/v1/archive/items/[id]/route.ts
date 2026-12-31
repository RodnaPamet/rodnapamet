import { keepDraft, removeItem } from '@rodnapamet/contracts';
import { MEMBERS, whoMay } from '../../../../../../src/http/access.ts';
import { perHour } from '../../../../../../src/http/rate-limit.ts';
import * as archive from '../../../../../../src/server/archive.ts';
import { defineRoute } from '../../../../../../src/server/route.ts';

/** The page keeps what somebody types a moment after they stop. */
export const PUT = defineRoute({
  contract: keepDraft,
  access: whoMay('contribute'),
  rateLimit: perHour(1500),
  handler: async ({ params, body, viewer }) => {
    const mentions = body.mentions.map(({ id, ...mention }) => ({ ...mention, ...(id && { id }) }));
    await archive.keepDraft(viewer, params.id, { ...body, mentions });
    return {};
  },
});

/** Everybody can take away what they have brought, also who may bring nothing any more. */
export const DELETE = defineRoute({
  contract: removeItem,
  access: MEMBERS,
  rateLimit: perHour(200),
  handler: async ({ params, viewer }) => {
    await archive.removeItem(viewer, params.id);
    return {};
  },
});
