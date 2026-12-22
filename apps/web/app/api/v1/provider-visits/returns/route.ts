import { returnFromProvider, visitOf } from '@rodnapamet/contracts';
import { EVERYONE } from '../../../../../src/http/access.ts';
import { defineRoute } from '../../../../../src/server/route.ts';
import { addressOf } from '../../../../../src/shell/places.ts';

/**
 * The browser does not send our ticket along with a form of another site, so nothing can happen yet.
 * What it brings goes on to a page of ours behind the #, which no server and no log ever sees.
 */
export const POST = defineRoute({
  contract: returnFromProvider,
  access: EVERYONE,
  rateLimit: { unlimited: 'It only names the next page, and does no other work.' },
  isSecret: true,
  handler: ({ body: { code, state } }) => {
    const page = addressOf('/vhod-s-profil', visitOf(state).language);
    const brought = code === undefined ? '' : `#${new URLSearchParams({ code, state }).toString()}`;
    return { address: page + brought };
  },
});
