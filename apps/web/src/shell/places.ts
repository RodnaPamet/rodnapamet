import { routing, type Locale } from '../i18n/routing.ts';
import type { Place } from './site-map.ts';

/**
 * The address of a page in a language. "createNavigation" of next-intl answers the same, but brings its links along,
 * and with them all of its translating into every browser. Nothing there needs either of them.
 */
export function addressOf(place: Place, locale: Locale): string {
  const { pathname, params } = typeof place === 'string' ? { pathname: place, params: {} } : place;
  const names: string | Readonly<Record<Locale, string>> = routing.pathnames[pathname];
  const address = Object.entries(params)
    .reduce(
      (path, [name, value]) => path.replace(`[${name}]`, encodeURIComponent(value)),
      typeof names === 'string' ? names : names[locale],
    )
    // The page of all regions is that of a region without a name.
    .replace(/(?!^)\/$/u, '');
  if (locale === routing.defaultLocale) return address;
  return address === '/' ? `/${locale}` : `/${locale}${address}`;
}

export const SITE_URL = new URL(process.env['SITE_URL'] ?? 'https://www.rodnapamet.bg');

/** Tells search engines which addresses are the same page in different languages. */
export function addressesFor(place: Place, locale: Locale) {
  const bulgarian = addressOf(place, 'bg');
  return {
    canonical: addressOf(place, locale),
    languages: { bg: bulgarian, en: addressOf(place, 'en'), 'x-default': bulgarian },
  };
}
