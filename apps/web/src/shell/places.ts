import { getPathname } from '../i18n/navigation.ts';
import type { Locale } from '../i18n/routing.ts';
import type { Place } from './site-map.ts';

export const addressOf = (place: Place, locale: Locale) => getPathname({ href: place, locale });

export const SITE_URL = new URL(process.env['SITE_URL'] ?? 'https://www.rodnapamet.bg');

/** Tells search engines which addresses are the same page in different languages. */
export function addressesFor(place: Place, locale: Locale) {
  const bulgarian = addressOf(place, 'bg');
  return {
    canonical: addressOf(place, locale),
    languages: { bg: bulgarian, en: addressOf(place, 'en'), 'x-default': bulgarian },
  };
}
