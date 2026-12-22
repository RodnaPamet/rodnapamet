import type { Metadata } from 'next';
import { getPathname } from '../i18n/navigation.ts';
import type { Locale } from '../i18n/routing.ts';
import type { RegionSlug } from '../regions.ts';

/** A page of the site, without its language. */
export type Place =
  '/' | { readonly pathname: '/oblast/[slug]'; readonly params: { readonly slug: RegionSlug } };

export const addressOf = (place: Place, locale: Locale) => getPathname({ href: place, locale });

export const SITE_URL = new URL(process.env['SITE_URL'] ?? 'https://www.rodnapamet.bg');

/** Tells search engines which addresses are the same page in different languages. */
export function addressesFor(place: Place, locale: Locale): NonNullable<Metadata['alternates']> {
  const bulgarian = addressOf(place, 'bg');
  return {
    canonical: addressOf(place, locale),
    languages: { bg: bulgarian, en: addressOf(place, 'en'), 'x-default': bulgarian },
  };
}
