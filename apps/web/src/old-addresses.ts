import bg from '../messages/bg.json' with { type: 'json' };
import { type RegionSlug, REGION_SLUGS } from './regions.ts';

export interface Move {
  readonly to: string;
  /** Browsers and search engines remember 308 for good. With 307 they ask again next time. */
  readonly status: 307 | 308;
}

/** Addresses of the first site, and what took their place. */
const MOVES: readonly (readonly [old: RegExp, to: string, status: Move['status']])[] = [
  [/^\/(?:index(?:\.php)?|about)$/u, '/', 308],
  [/^\/beliefs$/u, '/veruyu', 308],
  [/^\/(?:privacy|terms)$/u, '/lichni-danni', 308],
  // Old letters lead here with a number and a code, which no longer open anything.
  [/^(?:\/register)?\/remind(?:\/[^/]+\/[^/]+)?$/u, '/zabravena-tayna-duma', 308],
  [/^\/zone$/u, '/#Video', 308],
  // Accounts come in phase 3, and these will then lead to the pages of the member.
  [/^\/register(?:\/.*)?$/u, '/#Register', 307],
  [
    /^\/(?:login|logout|welcome|profile|relatives|friends|armorials|pedigree|admin)(?:\/.*)?$/u,
    '/#Login',
    307,
  ],
  [/^\/(?:cards\/post|unsubscribe)$/u, '/', 307],
  // Some programs ask for the icon here without looking at a page.
  [/^\/favicon\.ico$/u, '/icon.png', 308],
];

/** The map of the first site named the regions in Bulgarian, or by a spelling of its own. */
const OLD_SPELLINGS: Readonly<Record<string, RegionSlug>> = {
  kardjali: 'kardzhali',
  pazardjik: 'pazardzhik',
  smolian: 'smolyan',
  sofijska: 'sofia-oblast',
};

const REGIONS: ReadonlyMap<string, RegionSlug> = new Map([
  ...REGION_SLUGS.flatMap((slug): [string, RegionSlug][] => [
    [slug, slug],
    // The capital has a remark in brackets behind its name, which the old map did not have.
    [bg.regions[slug].replace(/ \(.+\)$/u, '').toLowerCase(), slug],
  ]),
  ...Object.entries(OLD_SPELLINGS),
]);

/** Bulgarian letters travel in code. Nonsense in that code is no address at all. */
export function readable(address: string): string | undefined {
  try {
    return decodeURIComponent(address);
  } catch {
    return undefined;
  }
}

/** Where something is now that the first site had at this address. */
export function moveOf(address: string): Move | undefined {
  const old = address.replace(/(?<=.)\/$/u, '');
  const region = REGIONS.get(/^\/zone\/(.+)$/u.exec(old)?.[1]?.toLowerCase() ?? '');
  if (region) return { to: `/oblast/${region}`, status: 308 };
  const move = MOVES.find(([pattern]) => pattern.test(old));
  return move && { to: move[1], status: move[2] };
}
