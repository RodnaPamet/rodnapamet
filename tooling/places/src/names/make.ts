import {
  isNameIn,
  type Catalogue,
  type NameLanguage,
  type PlaceName,
  type Settlement,
} from '@rodnapamet/domain';
import { toMetres } from '../borders.ts';
import { roughly, soundsIn, type Sounds } from './alike.ts';
import { fromAmerican } from './american.ts';
import { foreignNames, isAnother, otherNames, sorted, type Found } from './choose.ts';
import { settlementOf, type GeoPlace } from './geonames.ts';
import type { WikiName } from './wikidata.ts';

/** What the sources do not say by themselves. ours.ts holds it. */
export interface OurNames {
  /** Which of all the Turkish names in Wikidata is that of the town itself. */
  readonly turkish: Readonly<Record<string, readonly string[]>>;
  /** Mistakes in the sources: names that are none of the settlement with this present name. */
  readonly mistakes: Readonly<Record<string, readonly string[]>>;
}

export interface NameSources {
  readonly geo: readonly GeoPlace[];
  readonly official: readonly WikiName[];
  readonly other: readonly WikiName[];
  readonly ours: OurNames;
}

/** A list of names in which a village has the name of its neighbour has mixed them up. */
const NEIGHBOURS = 10_000;

/** Puts together the names that a settlement had or has beside its present one. */
export function makeNames(catalogue: Catalogue, sources: NameSources): PlaceName[] {
  const found = Map.groupBy(foundIn(catalogue, sources), ({ settlement }) => settlement);
  const isNeighbour = neighboursIn(catalogue.settlements);
  const namesakes = Map.groupBy(catalogue.settlements, ({ name }) => name);
  return catalogue.settlements.flatMap((settlement) => {
    const present = soundsIn(settlement.name, 'bg');
    const candidates = (found.get(settlement.id) ?? []).filter(
      (name) =>
        name.sounds.join('') !== present.join('') &&
        sources.ours.mistakes[settlement.name]?.includes(name.name) !== true &&
        !isNeighbour(settlement, name.sounds) &&
        (name.isSure || !isNoise(present, name)),
    );
    const bulgarian = sorted(candidates.filter(({ language }) => language === 'bg'));
    const isAlone = namesakes.get(settlement.name)?.length === 1;
    return [
      ...otherNames([present], bulgarian),
      ...(['tr', 'el', 'ro'] as const).flatMap((language) =>
        foreignNames([present], {
          names: candidates.filter((name) => name.language === language),
          former: bulgarian.filter((name) => isAnother(present, name)),
          isTheirs: isAlone || language !== 'tr',
        }),
      ),
    ].sort(
      (one, other) =>
        one.language.localeCompare(other.language) || one.name.localeCompare(other.name, 'bg'),
    );
  });
}

function foundIn(catalogue: Catalogue, { geo, official, other, ours }: NameSources): Found[] {
  const ofPlace = settlementOf(catalogue.settlements);
  const byEkatte = new Map(
    catalogue.settlements.map((settlement) => [settlement.ekatte, settlement]),
  );
  const fromWikidata = (names: readonly WikiName[], isSure: boolean) =>
    names.flatMap(({ ekatte, name: written, language, ...years }): Found[] => {
      const settlement = byEkatte.get(ekatte);
      const name = written.normalize('NFC').trim().replace(BEFORE_NAMES, '');
      return !settlement ||
        !isName(name, language) ||
        (!isSure && settlement.kind === 'town' && isOfTheArea(name))
        ? []
        : [
            {
              ...{ settlement: settlement.id, name, language, ...years },
              ...{ source: 'wikidata', isSure, sounds: soundsIn(name, language) },
            },
          ];
    });
  return [
    ...fromWikidata(official, true),
    ...fromWikidata(chosenTurkish(catalogue, other, ours), true),
    ...fromWikidata(other.flatMap(ofThePlace), false),
    ...geo.flatMap((place) => {
      const settlement = ofPlace(place)?.id;
      if (settlement === undefined) return [];
      return place.untagged.flatMap((written) => {
        const name = fromAmerican(written);
        if (name === undefined || !isName(name, 'bg')) return [];
        const sounds = soundsIn(name, 'bg');
        return [
          {
            settlement,
            name,
            language: 'bg' as const,
            source: 'geonames' as const,
            isSure: false,
            sounds,
          },
        ];
      });
    }),
  ];
}

/** "Село Слънчоглед", "гр. Елена". */
const BEFORE_NAMES = /^(?:(?:село|град) |(?:с|гр)\. ?)/iu;

/** "Самоковско" is all that lies around Самоков. */
function isOfTheArea(name: string): boolean {
  return /^\p{L}+[сш]?ко$/u.test(name);
}

function chosenTurkish(
  { settlements }: Catalogue,
  other: readonly WikiName[],
  { turkish }: OurNames,
): WikiName[] {
  return Object.entries(turkish).flatMap(([town, names]) => {
    const { ekatte } = settlements.find(({ name, kind }) => name === town && kind === 'town') ?? {};
    return names.map((name) => {
      const found = other.find(
        (one) => one.ekatte === ekatte && one.language === 'tr' && one.name === name,
      );
      if (!found) throw new Error(`Wikidata no longer has the name "${name}" for ${town}.`);
      return found;
    });
  });
}

/** "Avluköy (Bulgaristan)" is the name of the village; a "Şumnu" beside it is that of its district. */
function ofThePlace(name: WikiName): WikiName[] {
  if (name.language !== 'tr') return [name];
  const stem = /^([^(,]+?),? \(?Bulgaristan\)?$/u.exec(name.name)?.[1];
  return stem === undefined ? [] : [{ ...name, name: stem }];
}

/** Lists also have districts, monasteries, sayings about a place and names in brackets. */
function isName(name: string, language: NameLanguage): boolean {
  return (
    isNameIn(language, name) &&
    /^\p{Lu}\p{Ll}/u.test(name) &&
    name.split(/[ -]/u).length <= 3 &&
    !NOT_IN_NAMES.test(name)
  );
}

/** "Развалина" is a ruin, and the others are parts of sentences. */
const NOT_IN_NAMES = /(?:^| )(?:община|развалина|мина|на|под|в|край)(?: |$)/iu;

function neighboursIn(settlements: readonly Settlement[]) {
  const bySound = Map.groupBy(settlements, ({ name }) => soundsIn(name, 'bg').join(''));
  return (settlement: Settlement, sounds: Sounds): boolean => {
    const [x, y] = toMetres(settlement);
    return (bySound.get(sounds.join('')) ?? []).some((other) => {
      const at = toMetres(other);
      return other !== settlement && Math.hypot(at[0] - x, at[1] - y) < NEIGHBOURS;
    });
  };
}

/** The present name as a foreigner wrote it down, or only a part of it. */
function isNoise(present: Sounds, { language, source, sounds }: Found): boolean {
  if (language === 'bg' && source === 'wikidata') {
    return sounds.every((word) => present.includes(word));
  }
  const words = present.map((word) => roughly([word]));
  return (
    roughly(sounds) === roughly(present) ||
    present.join('').startsWith(sounds.join('')) ||
    sounds.every((word) => words.includes(roughly([word])))
  );
}
