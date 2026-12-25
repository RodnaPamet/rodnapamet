import type { MetadataRoute } from 'next';
import { routing } from '../src/i18n/routing.ts';
import { allWholes, settlementsWithPage } from '../src/server/places.ts';
import { addressesFor, addressOf, SITE_URL } from '../src/shell/places.ts';
import {
  municipalityPage,
  type Place,
  PUBLIC_PLACES,
  settlementPage,
} from '../src/shell/site-map.ts';

const full = (address: string) => new URL(address, SITE_URL).href;

/** Not at build time, because the places stand in the database. */
export const dynamic = 'force-dynamic';

/** Every page that is for everybody, in every language, for search engines. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = [...PUBLIC_PLACES, ...(await municipalities())].flatMap((place) =>
    routing.locales.map((locale) => {
      const { canonical, languages } = addressesFor(place, locale);
      return {
        url: full(canonical),
        alternates: { languages: { bg: full(languages.bg), en: full(languages.en) } },
      };
    }),
  );
  return [...pages, ...(await settlements())];
}

/** More than twenty thousand, so each only names itself. Its page says where the other language is. */
async function settlements() {
  const all = await settlementsWithPage();
  return all.flatMap((settlement) =>
    routing.locales.map((locale) => ({ url: full(addressOf(settlementPage(settlement), locale)) })),
  );
}

async function municipalities(): Promise<Place[]> {
  const wholes = await allWholes();
  return wholes.flatMap((whole) =>
    whole.parts.map(({ slug }) => municipalityPage({ whole, slug })),
  );
}
