import {
  isNameIn,
  namedAbroad,
  type CatalogueAbroad,
  type Named,
  type NameLanguage,
  type PlaceName,
} from '@rodnapamet/domain';
import { differenceOf, soundsIn, type Sounds } from '../names/alike.ts';
import {
  foreignNames,
  isAnother,
  nameOf,
  otherNames,
  sorted,
  type Found,
} from '../names/choose.ts';
import type { AnswerAboutName } from './answers.ts';
import type { OurCorrections } from './ours.ts';

/** Wikidata says it, unless there is another source. */
type Told = AnswerAboutName & Partial<Pick<PlaceName, 'source'>>;

/**
 * Makes the names of the places abroad: the one that the state writes, the older ones in its
 * language, and the others in Bulgarian and Turkish.
 */
export function makeNamesAbroad(
  answers: readonly AnswerAboutName[],
  catalogue: CatalogueAbroad,
  { mistakes, moreNames }: Pick<OurCorrections, 'mistakes' | 'moreNames'>,
): PlaceName[] {
  const ours = Object.entries(moreNames).flatMap(([wikidata, names]) =>
    names.map((name): Told => ({
      ...{ wikidata, name, language: 'bg', from: 'alias', source: 'geonames' },
    })),
  );
  const found = Map.groupBy(
    [...answers, ...ours].flatMap((answer: Told) => {
      const name = clean(answer);
      const isOne = name !== undefined && !mistakes[answer.wikidata]?.includes(name);
      return isOne ? [{ ...answer, name }] : [];
    }),
    ({ wikidata }) => wikidata,
  );
  const settlements = new Map(catalogue.settlements.map((one) => [one.id, one]));
  const places = namedAbroad(catalogue).settlements;
  const namesakes = Map.groupBy(places, ({ name }) => name);
  return places.flatMap((place) => {
    const settlement = settlements.get(place.id);
    return namesOf(place, found.get(settlement?.wikidata ?? '') ?? [], {
      isAlone: namesakes.get(place.name)?.length === 1,
      isTown: settlement?.kind === 'town',
    });
  });
}

function namesOf(
  { id, name, language }: Required<Named>,
  answers: readonly Told[],
  { isAlone, isTown }: { readonly isAlone: boolean; readonly isTown: boolean },
): PlaceName[] {
  const answersIn = (wanted: NameLanguage) => answers.filter((one) => one.language === wanted);
  const own = answersIn(language);
  const present = presentOf(own);
  const inBulgarian = [soundsIn(name, 'bg')];
  const inItsState = present ? [soundsIn(present.name, language)] : [];
  const presents = [...inBulgarian, ...inItsState];
  const othersThan = (known: readonly Sounds[], names: readonly Told[]) =>
    sorted(
      names
        .map((one) => asFound(id, one, isTown))
        .filter((one) => known.every((sounds) => differenceOf(sounds, one.sounds) > 0)),
    );
  const bulgarian = othersThan(presents, answersIn('bg'));
  const older = othersThan(inItsState, withoutLonger(own, present));
  const isOlder = (one: Found) => presents.every((sounds) => isAnother(sounds, one));
  return [
    ...(present ? [nameOf(asFound(id, present, isTown), 'present')] : []),
    ...otherNames(presents, bulgarian),
    ...otherNames(inItsState, older),
    ...foreignNames(presents, {
      // Many a Turkish entry repeats the Romanian name, letter by letter.
      names: othersThan(presents, language === 'tr' ? [] : answersIn('tr')).filter(
        ({ name: turkish }) => turkish !== present?.name,
      ),
      former: [...bulgarian, ...older].filter(isOlder),
      isTheirs: isAlone,
    }),
  ].sort(
    (one, other) =>
      one.language.localeCompare(other.language) || one.name.localeCompare(other.name, 'bg'),
  );
}

/** The title of the article is newer than what the others say: they have many a name of before 1926. */
function presentOf(own: readonly Told[]): Told | undefined {
  const of = (from: AnswerAboutName['from']) =>
    own
      .filter((one) => one.from === from && one.until === undefined)
      .toSorted((one, other) => (other.since ?? 0) - (one.since ?? 0));
  const [title, ...others] = [...of('label'), ...of('native'), ...of('official')];
  return others.find((other) => title?.name.startsWith(`${other.name} `)) ?? title;
}

function asFound(
  settlement: number,
  { name, language, from, since, until, source = 'wikidata' }: Told,
  isTown: boolean,
): Found {
  return {
    ...{ settlement, name, language, source },
    ...(since === undefined ? {} : { since }),
    ...(until === undefined ? {} : { until }),
    sounds: soundsIn(name, language),
    // Everybody knows a town: its article in Turkish is about it, and not about a namesake.
    isSure: from === 'official' || (isTown && language === 'tr' && from === 'label'),
  };
}

/** Νεοχώρι Μελίκης is only the Νεοχώρι near Μελίκη, and Παραλία only a part of a name. */
function withoutLonger(names: readonly Told[], present: Told | undefined): Told[] {
  return names.filter(
    ({ name }) =>
      present?.name.startsWith(`${name} `) !== true &&
      !names.some((other) => name.startsWith(`${other.name} `)),
  );
}

/** Longer ones are descriptions. */
const MOST_WORDS = 4;

/** Greek articles name the prefecture behind the village. */
const PREFECTURE =
  /,? (?:Γρεβενών|Δράμας|Έβρου|Ημαθίας|Θεσσαλονίκης|Καβάλας|Καστοριάς|Κιλκίς|Κοζάνης|Ξάνθης|Πέλλας|Πιερίας|Ροδόπης|Σερρών|Φλώρινας|Χαλκιδικής)$/u;

/** Words of Romanian, Serbian and Turkish that say what a place is, not what it is called. */
const SORT =
  /^(?:Comuna|Orașul|Municipiul|Satul|Град) | (?:Belediyesi|bucak merkezi?|ili|ilçesi|[Kk]öyü)$/u;

/** The "community of …" is not the village itself. */
const COMMUNITY = /^(?:Δημοτικό διαμέρισμα|Κοινότητα) /u;

const SERBIAN = new Map(
  Object.entries({
    ...{ lj: 'љ', nj: 'њ', dž: 'џ', a: 'а', b: 'б', c: 'ц', č: 'ч', ć: 'ћ', d: 'д', đ: 'ђ' },
    ...{ e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н' },
    ...{ o: 'о', p: 'п', r: 'р', s: 'с', š: 'ш', t: 'т', u: 'у', v: 'в', z: 'з', ž: 'ж' },
  }).flatMap(([latin, letter]) => [
    [latin, letter],
    [latin.charAt(0).toUpperCase() + latin.slice(1), letter.toUpperCase()],
  ]),
);

/** Letters that a language has in two ways. We keep the one of its state. */
const LETTERS: Partial<Record<NameLanguage, (name: string) => string>> = {
  el: (name) => name.replaceAll('o', 'ο'),
  ro: (name) => name.replace(/[ŞşŢţ]/gu, (letter) => ({ Ş: 'Ș', ş: 'ș', Ţ: 'Ț' })[letter] ?? 'ț'),
  sr: (name) => name.replace(/lj|nj|dž|[a-zčćđšž]/giu, (letter) => SERBIAN.get(letter) ?? letter),
  mk: (name) => name.replaceAll("'", '’'),
  uk: (name) => name.replaceAll('\u0301', '').replaceAll("'", '’'),
};

/** A name without what stands around it, if it is one in the language. */
function clean({ name: written, language }: AnswerAboutName): string | undefined {
  const letters = LETTERS[language] ?? ((name: string) => name);
  const name = letters(written)
    .normalize('NFC')
    .replace(/ ?[(,].*$/u, '')
    .replace(' - ', '-')
    .replace(PREFECTURE, '')
    .replace(SORT, '');
  const isIt =
    isNameIn(language, name) && name.split(' ').length <= MOST_WORDS && !COMMUNITY.test(name);
  return isIt ? name : undefined;
}
