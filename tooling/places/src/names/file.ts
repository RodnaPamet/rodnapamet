import type { PlaceName } from '@rodnapamet/domain';
import { inLines } from '../lists.ts';

/** What a file with names of places holds. */
export interface NamesFile {
  readonly sources: readonly string[];
  readonly names: readonly PlaceName[];
}

/** The text of the file with names of places. */
export function textOfNames({ sources, names }: NamesFile): string {
  return `{\n${inLines('sources', sources)},\n${inLines('names', names)}\n}\n`;
}

/** How GeoNames and Wikidata are named, wherever the names go. The first one asks for what we changed. */
export const SOURCES = {
  geonames: 'GeoNames, www.geonames.org, CC BY 4.0; chosen, compared and written in Cyrillic by us',
  wikidata: 'Wikidata, www.wikidata.org, CC0 1.0; chosen and compared by us',
} as const;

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
