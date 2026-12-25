import type { PlaceName } from '@rodnapamet/domain';

/** What packages/db/data/place-names.json holds. */
export interface NamesFile {
  readonly sources: readonly string[];
  readonly names: readonly PlaceName[];
}

/** The text of the file: one name on each line, so that a change is a readable one. */
export function textOfNames(names: readonly PlaceName[]): string {
  const lines = (items: readonly unknown[]) =>
    `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`;
  return `{\n  "sources": ${lines(SOURCES)},\n  "names": ${lines(names)}\n}\n`;
}

/** The licence of GeoNames asks for its name and for what we changed, wherever the names go. */
const SOURCES = [
  'GeoNames, www.geonames.org, CC BY 4.0; chosen, compared and written in Cyrillic by us',
  'Wikidata, www.wikidata.org, CC0 1.0; chosen and compared by us',
];

/** How many names came and went, for the person who renews the list. */
export function changesIn(before: readonly PlaceName[], after: readonly PlaceName[]): string {
  const keys = (names: readonly PlaceName[]) => new Set(names.map((name) => JSON.stringify(name)));
  const [old, now] = [keys(before), keys(after)];
  const missingIn = (one: ReadonlySet<string>, other: ReadonlySet<string>) =>
    [...other].filter((key) => !one.has(key)).length;
  const settlements = new Set(after.map(({ settlement }) => settlement)).size;
  return [
    `Names: ${now.size} of ${settlements} settlements`,
    `(${missingIn(old, now)} new or changed, ${missingIn(now, old)} gone or changed)`,
  ].join(' ');
}
