import { routing } from '../i18n/routing.ts';
import { REGION_SLUGS, type RegionSlug } from '../regions.ts';

const REGION = '/oblast/[slug]';

/** A page of the site, without its language. */
export type Place =
  | Exclude<keyof typeof routing.pathnames, typeof REGION>
  | { readonly pathname: typeof REGION; readonly params: { readonly slug: RegionSlug } };

export const regionPage = (slug: RegionSlug): Place => ({ pathname: REGION, params: { slug } });

/** Every page that visitors may look for. Any other address is answered with "not found". */
export const PLACES: readonly Place[] = [
  '/',
  '/veruyu',
  '/lichni-danni',
  '/zabravena-tayna-duma',
  ...REGION_SLUGS.map(regionPage),
];

/** Where a page lies in the folder "app", as in "/bg/oblast/vidin". */
function folderOf(place: Place, locale: string): string {
  if (place === '/') return `/${locale}`;
  if (typeof place === 'string') return `/${locale}${place}`;
  return `/${locale}${place.pathname.replace('[slug]', place.params.slug)}`;
}

const FOLDERS: ReadonlySet<string> = new Set(
  routing.locales.flatMap((locale) => PLACES.map((place) => folderOf(place, locale))),
);

export const isPage = (folder: string) => FOLDERS.has(folder);
