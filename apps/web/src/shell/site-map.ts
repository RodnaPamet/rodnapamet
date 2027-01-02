import type { SettlementInList } from '@rodnapamet/core/places';
import { inAddress } from '@rodnapamet/domain';
import { routing } from '../i18n/routing.ts';
import {
  isLand,
  isRegion,
  LAND_SLUGS,
  type LandSlug,
  REGION_SLUGS,
  type RegionSlug,
} from '../regions.ts';

/** A region of Bulgaria, or a land beyond its borders. */
export type Whole =
  | { readonly kind: 'region'; readonly slug: RegionSlug }
  | { readonly kind: 'land'; readonly slug: LandSlug };

/** Whether the site has a page for it: the names of regions and lands stand in the messages. */
export const isWhole = <Some extends { readonly kind: Whole['kind']; readonly slug: string }>(
  some: Some,
): some is Some & Whole => (some.kind === 'region' ? isRegion(some.slug) : isLand(some.slug));

export interface Municipality {
  readonly whole: Whole;
  /** Its name in addresses, which is its own only within the whole. */
  readonly slug: string;
}

/** The folder of each kind, whose name is also a part of the Bulgarian address. */
const FOLDERS = { region: '/oblast', land: '/zemya' } as const;

type FolderOfWhole = (typeof FOLDERS)[Whole['kind']];

/** Everything that is not a town is a village in its address, also a monastery or a hamlet. */
const SETTLED = { town: '/grad', village: '/selo' } as const;

type FolderOfSettled = (typeof SETTLED)[keyof typeof SETTLED];
type WithParams =
  | `${FolderOfWhole}/[slug]`
  | `${FolderOfWhole}/[slug]/[municipality]`
  | `${FolderOfSettled}/[settlement]`
  | '/arhiv/[item]';

/** A page of the site, without its language. */
export type Place =
  | Exclude<keyof typeof routing.pathnames, WithParams>
  | { readonly pathname: `${FolderOfWhole}/[slug]`; readonly params: { readonly slug: string } }
  | {
      readonly pathname: `${FolderOfWhole}/[slug]/[municipality]`;
      readonly params: { readonly slug: string; readonly municipality: string };
    }
  | SettlementPlace
  | { readonly pathname: '/arhiv/[item]'; readonly params: { readonly item: string } };

export interface SettlementPlace {
  readonly pathname: `${FolderOfSettled}/[settlement]`;
  readonly params: { readonly settlement: string };
}

/** The page of a region or a land, which lists its municipalities. */
export const wholePage = ({ kind, slug }: Whole): Place => ({
  pathname: `${FOLDERS[kind]}/[slug]`,
  params: { slug },
});

/** What stands before their names in the addresses of all regions, or of all lands. */
export const allOf = (kind: Whole['kind']): Place => ({
  pathname: `${FOLDERS[kind]}/[slug]`,
  params: { slug: '' },
});

/** The page of a municipality, which lists its places. */
export const municipalityPage = ({ whole, slug }: Municipality): Place => ({
  pathname: `${FOLDERS[whole.kind]}/[slug]/[municipality]`,
  params: { slug: whole.slug, municipality: slug },
});

/** What stands before their names in the addresses of all towns, or of all villages. */
export const allSettled = (kind: keyof typeof SETTLED): Place => ({
  pathname: `${SETTLED[kind]}/[settlement]`,
  params: { settlement: '' },
});

/**
 * The page of a settlement, as in "/selo/belitsa-62". The number alone finds it, because many share a
 * name and any of them may be corrected.
 */
export const settlementPage = ({
  id,
  kind,
  nameLatin,
}: Pick<SettlementInList, 'id' | 'kind' | 'nameLatin'>): SettlementPlace => ({
  pathname: `${kind === 'town' ? SETTLED.town : SETTLED.village}/[settlement]`,
  params: { settlement: `${inAddress(nameLatin)}-${id}` },
});

/** The page of something in the archive. Its number is all that the address says of it. */
export const itemPage = (item: string): Place => ({ pathname: '/arhiv/[item]', params: { item } });

export const REGIONS: readonly Whole[] = REGION_SLUGS.map((slug) => ({ kind: 'region', slug }));
export const LANDS: readonly Whole[] = LAND_SLUGS.map((slug) => ({ kind: 'land', slug }));

/** Every page that anybody may look for. Municipalities and settlements stand in the database. */
export const PUBLIC_PLACES: readonly Place[] = [
  '/',
  '/veruyu',
  '/pishi-ni',
  '/saratnitsi',
  '/kak-pazim-arhiva',
  '/mesta',
  '/arhiv',
  '/lichni-danni',
  '/lichni-danni/profil',
  '/lichni-danni/prinos',
  '/lichni-danni/iskane',
  '/vhod-s-telefon',
  '/zabravena-tayna-duma',
  '/ottegli-saglasie',
  ...REGIONS.map(wholePage),
  ...LANDS.map(wholePage),
];

/** They have something to say only to one person, so search engines do not need them. */
export const OWN_PLACES = [
  '/vhod-s-profil',
  '/potvardi-adresa',
  '/nova-tayna-duma',
  '/spri-izvestiyata',
  '/spri-promyanata',
  '/potvardi-novini',
  '/potvardi-iskane',
  '/signal',
  '/spodeleno',
  '/moyat-profil',
  '/moyat-profil/vhod',
  '/moyat-profil/klyuchove',
  '/moyat-profil/zapisi',
  '/moyat-profil/izvestiya',
  '/moyat-profil/saglasiya',
  '/moyat-profil/danni',
  '/prinos',
  '/prinos/zapis',
  '/prinos/interviu',
  '/popravka',
  '/popravka/tekst',
  '/popravki',
  '/pazitel',
  '/lipsva-myasto',
  '/ekip',
  '/ekip/zapis',
  '/ekip/pregled',
  '/ekip/signali',
  '/ekip/pochinali',
  '/ekip/iskaniya',
  '/ekip/paziteli',
  '/ekip/lipsvashti-mesta',
  '/ekip/izgubeni-profili',
  '/ekip/saglasiya',
] as const satisfies readonly Place[];

/** Every page that visitors can open, except for those that only the database knows: see below. */
export const PLACES: readonly Place[] = [...PUBLIC_PLACES, ...OWN_PLACES];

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
  return Object.entries(place.params).reduce<string>(
    (folder, [name, value]) => folder.replace(`[${name}]`, value),
    `/${locale}${place.pathname}`,
  );
}

const foldersOf = (places: readonly Place[]): ReadonlySet<string> =>
  new Set(routing.locales.flatMap((locale) => places.map((place) => folderOf(place, locale))));

const PAGE_FOLDERS = foldersOf(PLACES);
const PATTERN_FOLDERS = foldersOf(PATTERNS);

export const isPage = (folder: string) => PAGE_FOLDERS.has(folder);
export const isPattern = (folder: string) => PATTERN_FOLDERS.has(folder);

/** The municipality whose page would lie in a folder. Only the database knows whether it is there. */
export function municipalityAt(folder: string): Municipality | undefined {
  const [, , start, wholeSlug, slug, ...more] = folder.split('/');
  const whole = [...REGIONS, ...LANDS].find(
    (each) => FOLDERS[each.kind] === `/${start}` && each.slug === wholeSlug,
  );
  return whole && slug && more.length === 0 ? { whole, slug } : undefined;
}

/** The number of the settlement whose page would lie in a folder, whatever name stands before it. */
export function settlementAt(folder: string): string | undefined {
  const [, , start, name = '', ...more] = folder.split('/');
  const isSettled = Object.values(SETTLED).some((each) => each === `/${start}`);
  return isSettled && more.length === 0 ? numberIn(name) : undefined;
}

/** "62" of "belitsa-62". */
export const numberIn = (name: string) => /(?:^|-)(\d+)$/u.exec(name)?.[1];
