import type { MetadataRoute } from 'next';
import { routing } from '../src/i18n/routing.ts';
import { addressesFor, SITE_URL } from '../src/shell/places.ts';
import { PUBLIC_PLACES } from '../src/shell/site-map.ts';

const full = (address: string) => new URL(address, SITE_URL).href;

/** Every page that is for everybody, in every language, for search engines. */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PLACES.flatMap((place) =>
    routing.locales.map((locale) => {
      const { canonical, languages } = addressesFor(place, locale);
      return {
        url: full(canonical),
        alternates: { languages: { bg: full(languages.bg), en: full(languages.en) } },
      };
    }),
  );
}
