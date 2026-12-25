import path from 'node:path';
import type { NameLanguage } from '@rodnapamet/domain';
import { readCsv } from './tables.ts';

/** A name that Wikidata has for the settlement with this EKATTE. */
export interface WikiName {
  readonly ekatte: string;
  readonly name: string;
  readonly language: NameLanguage;
  readonly since?: number;
  readonly until?: number;
}

/** Reads the answers to the two questions in tooling/places/queries. */
export function readWikidata(folder: string): { official: WikiName[]; other: WikiName[] } {
  const official = readCsv(path.join(folder, 'official-names.csv'), [
    'ekatte',
    'name',
    'language',
    'since',
    'until',
  ]);
  const other = readCsv(path.join(folder, 'other-names.csv'), ['ekatte', 'name', 'language']);
  return {
    official: official.flatMap(({ since, until, language, ...name }) =>
      isOurs(language)
        ? [{ ...name, language, ...yearOf('since', since), ...yearOf('until', until) }]
        : [],
    ),
    other: other.flatMap((name) =>
      isOurs(name.language) ? [{ ...name, language: name.language }] : [],
    ),
  };
}

/** English and Russian labels are transcriptions of the Bulgarian name. */
function isOurs(language: string): language is NameLanguage {
  return ['bg', 'tr', 'el', 'ro'].includes(language);
}

/**
 * Dates are written like 1934-08-14T00:00:00Z. Some statements say "unknown" with an address, and
 * those before 1878 are the years of old books: no state gave names to villages then.
 */
export function yearOf<Key extends string>(key: Key, date: string): Partial<Record<Key, number>> {
  const year = Number(/^(\d{4})-/u.exec(date)?.[1] ?? 0);
  return year < 1878 ? {} : ({ [key]: year } as Record<Key, number>);
}
