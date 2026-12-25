import type { MetadataRoute } from 'next';
import { routing } from '../src/i18n/routing.ts';
import { allWholes } from '../src/server/places.ts';
import { addressesFor, SITE_URL } from '../src/shell/places.ts';
import { municipalityPage, type Place, PUBLIC_PLACES } from '../src/shell/site-map.ts';

const full = (address: string) => new URL(address, SITE_URL).href;

/** Not at build time, because the municipalities stand in the database. */
export const dynamic = 'force-dynamic';

/** Every page that is for everybody, in every language, for search engines. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [...PUBLIC_PLACES, ...(await municipalities())].flatMap((place) =>
    routing.locales.map((locale) => {
      const { canonical, languages } = addressesFor(place, locale);
      return {
        url: full(canonical),
        alternates: { languages: { bg: full(languages.bg), en: full(languages.en) } },
      };
    }),
  );
}

async function municipalities(): Promise<Place[]> {
  const wholes = await allWholes();
  return wholes.flatMap((whole) =>
    whole.parts.map(({ slug }) => municipalityPage({ whole, slug })),
  );
}
