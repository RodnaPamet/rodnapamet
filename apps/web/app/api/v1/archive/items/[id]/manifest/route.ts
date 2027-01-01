import { openManifest, Refusal } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../../../src/http/access.ts';
import { perMinute } from '../../../../../../../src/http/rate-limit.ts';
import { manifestFor } from '../../../../../../../src/item/manifest.ts';
import { openWithPages } from '../../../../../../../src/server/archive.ts';
import { findSettlements } from '../../../../../../../src/server/places.ts';
import { defineRoute } from '../../../../../../../src/server/route.ts';

export const GET = defineRoute({
  contract: openManifest,
  access: EVERYONE,
  rateLimit: perMinute(60),
  // No longer than the page of the item is kept, so that both end together.
  keepFor: 60,
  isForOtherSites: true,
  handler: async ({ params: { id } }) => {
    const lent = await openWithPages(id);
    if (!lent) throw new Refusal('not_found');
    return manifestFor({ id, ...lent, places: await findSettlements(lent.item.settlements) });
  },
});
