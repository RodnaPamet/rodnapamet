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
  '/pishi-ni',
  '/saratnitsi',
  '/lichni-danni',
  '/zabravena-tayna-duma',
  ...REGION_SLUGS.map(regionPage),
];

/** Samples for the people who build the site. Only a test site shows them: see proxy.ts. */
export const PATTERNS = [
  '/obraztsi',
  '/obraztsi/selo',
  '/obraztsi/prazno-selo',
  '/obraztsi/arhiv',
  '/obraztsi/darvo',
] as const satisfies readonly Place[];

/** Where a page lies in the folder "app", as in "/bg/oblast/vidin". */
function folderOf(place: Place, locale: string): string {
  if (place === '/') return `/${locale}`;
  if (typeof place === 'string') return `/${locale}${place}`;
  return `/${locale}${place.pathname.replace('[slug]', place.params.slug)}`;
}

const foldersOf = (places: readonly Place[]): ReadonlySet<string> =>
  new Set(routing.locales.flatMap((locale) => places.map((place) => folderOf(place, locale))));

const PAGE_FOLDERS = foldersOf(PLACES);
const PATTERN_FOLDERS = foldersOf(PATTERNS);

export const isPage = (folder: string) => PAGE_FOLDERS.has(folder);
export const isPattern = (folder: string) => PATTERN_FOLDERS.has(folder);
