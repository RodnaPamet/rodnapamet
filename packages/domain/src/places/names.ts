import { NAME_LANGUAGES, soundOf, type NameLanguage } from '../orthography/sound.ts';
import { about, repeated } from './faults.ts';

/**
 * What a name is to its settlement:
 * - present: the one that the state uses today;
 * - former: one that it had before, or by which older lists and maps know it;
 * - local: one that the people there use;
 * - foreign: the one in another language;
 * - spelling: another way to write one of these. It helps to find the place and is not shown.
 */
export const PLACE_NAME_KINDS = ['present', 'former', 'local', 'foreign', 'spelling'] as const;
export type PlaceNameKind = (typeof PLACE_NAME_KINDS)[number];

/** Where we have a name from. docs/places.md says more about each. */
export const PLACE_NAME_SOURCES = ['register', 'geonames', 'wikidata'] as const;
export type PlaceNameSource = (typeof PLACE_NAME_SOURCES)[number];

/** A name of a settlement beside its present one in Bulgarian. */
export interface PlaceName {
  /** The id of the settlement. */
  readonly settlement: number;
  readonly name: string;
  readonly language: NameLanguage;
  readonly kind: PlaceNameKind;
  /** The years in which the state gave it the name and took it away, where the source knows them. */
  readonly since?: number;
  readonly until?: number;
  readonly source: PlaceNameSource;
}

const LETTERS: Readonly<Record<NameLanguage, string>> = {
  bg: 'А-Яа-я',
  tr: 'A-Za-zÂÇĞİÎÖŞÛÜâçğıîöşûü',
  el: '\\p{Script=Greek}',
  ro: 'A-Za-zĂÂÎȘȚăâîșț',
  mk: 'А-ИК-Ша-ик-шЃЅЈЉЊЌЏѓѕјљњќџ’',
  sr: 'А-ИК-Ша-ик-шЂЈЉЊЋЏђјљњћџ',
  uk: 'А-ЩЬЮЯа-щьюяҐЄІЇґєії’',
  sq: 'A-Za-zÇËçë',
};

const NAMES = new Map(
  NAME_LANGUAGES.map((language) => {
    const letters = `[${LETTERS[language]}]`;
    return [language, new RegExp(`^(?=’?\\p{Lu})${letters}+(?:[ -]${letters}+)*$`, 'u')];
  }),
);

/** Whether a name is written in the letters of a language, with a capital in front. */
export function isNameIn(language: NameLanguage, name: string): boolean {
  return NAMES.get(language)?.test(name) === true;
}

/** Before 1878 no state wrote down when a village got its name. */
const OLDEST = 1878;

/** A settlement to which the names of a list belong. */
export interface Named {
  readonly id: number;
  /** Its present name in Bulgarian. */
  readonly name: string;
  /** The language in which its state writes, if that is not Bulgarian. */
  readonly language?: NameLanguage;
}

/** What is wrong with a list of names, one sentence for each fault. */
export function faultsOfNames(
  names: readonly PlaceName[],
  { validOn, settlements }: { readonly validOn: string; readonly settlements: readonly Named[] },
): string[] {
  const present = new Map(settlements.map((settlement) => [settlement.id, settlement]));
  const latest = Number(validOn.slice(0, 4));
  const isYear = (year: number) => Number.isInteger(year) && year >= OLDEST && year <= latest;
  return [
    ...repeated('Name', names, ({ settlement, language, name }) =>
      [settlement, language, name].join(' '),
    ),
    ...repeated('Present name of settlement', names, ({ settlement, kind }) =>
      kind === 'present' ? String(settlement) : undefined,
    ),
    ...names.flatMap(({ settlement, name, language, kind, since, until }) => {
      const here = present.get(settlement);
      const isOfTheState = language === (here?.language ?? 'bg');
      const isOwn = isOfTheState || language === 'bg';
      return about(`"${name}" of settlement ${settlement}`, [
        [here !== undefined, 'belongs to no settlement'],
        [isNameIn(language, name), `is no name in the language "${language}"`],
        [soundOf(name, language) !== '', 'has no sound'],
        [language !== 'bg' || name !== here?.name, 'is the present name'],
        [kind !== 'present' || (isOfTheState && language !== 'bg'), 'is not what the state writes'],
        [kind !== 'foreign' || !isOwn, 'is not foreign'],
        [(kind !== 'former' && kind !== 'local') || isOwn, 'is foreign'],
        [isYear(since ?? latest) && isYear(until ?? latest), 'has a year that cannot be'],
        [(since ?? OLDEST) <= (until ?? latest), 'ended before it began'],
      ]);
    }),
  ];
}
