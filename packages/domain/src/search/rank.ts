import type { PlaceNameKind } from '../places/names.ts';
import { soundOf } from '../orthography/sound.ts';
import { bonesOf, FEWEST_BONES, mistakesBetween, SHORTEST_WITH_MISTAKE } from './likeness.ts';
import type { Question, Reading } from './question.ts';

/** A name in the index that may be the one that somebody typed. */
export interface Candidate {
  readonly settlement: string;
  readonly sound: string;
  readonly before: string;
  readonly bones: string;
  readonly nameKind: PlaceNameKind;
  readonly isTown: boolean;
  readonly obscurity: number;
  /** The names of its municipality, its region or land, and its country. */
  readonly areas: readonly string[];
}

/** What may separate a name from the one that was typed, and how much each of these weighs. */
const COST = {
  /** It is not what the place is called today. */
  otherName: 15,
  /** It is only the end of the name. */
  end: 22,
  /** It goes on where the typed one ends. */
  unfinished: 20,
  letterToCome: 3,
  mostLettersToCome: 4,
  /** Unstressed vowels sound alike, and so do consonants at the end of a word. */
  mistakeOfHearing: 40,
  mistake: 45,
  anotherMistake: 25,
  /** In a short name a mistake changes much. */
  short: 10,
  unfinishedWithMistakes: 70,
  /** "с. Сопот" may be the town of Сопот after all. */
  otherKind: 30,
  elsewhere: 45,
  /** Nobody said where the name ends. */
  guess: 5,
} as const;

/**
 * The candidates that fit the question, the most likely first and each settlement once, by the name
 * that fits best.
 */
export function rank<Some extends Candidate>(
  question: Question,
  candidates: readonly Some[],
): Some[] {
  const areas = new Map<string, readonly string[]>();
  const soundsOfArea = (area: string) => {
    const known = areas.get(area) ?? endsOf(area);
    areas.set(area, known);
    return known;
  };
  const best = new Map<string, { candidate: Some; cost: number }>();
  for (const candidate of candidates) {
    const sounds = candidate.areas.flatMap(soundsOfArea);
    const cost =
      candidate.obscurity +
      (question.isTown === null || question.isTown === candidate.isTown ? 0 : COST.otherKind) +
      Math.min(...question.readings.map((reading) => costOf(reading, candidate, sounds)));
    if (cost < (best.get(candidate.settlement)?.cost ?? Infinity)) {
      best.set(candidate.settlement, { candidate, cost });
    }
  }
  return [...best.values()]
    .sort((a, b) => a.cost - b.cost || a.candidate.sound.length - b.candidate.sound.length)
    .map(({ candidate }) => candidate);
}

function costOf(reading: Reading, candidate: Candidate, areas: readonly string[]): number {
  const elsewhere = reading.within.filter((within) => !isWithin(within, areas)).length;
  if (reading.isGuess && elsewhere > 0) return Infinity;
  return (
    Math.min(...reading.sounds.map((sound) => difference(sound, candidate))) +
    costOfBefore(reading.before, candidate) +
    (candidate.nameKind === 'present' ? 0 : COST.otherName) +
    elsewhere * COST.elsewhere +
    (reading.isGuess ? COST.guess : 0)
  );
}

function difference(typed: string, { sound, bones }: Candidate): number {
  if (typed === sound) return 0;
  if (sound.startsWith(typed)) {
    const letters = Math.min(sound.length - typed.length, COST.mostLettersToCome);
    return COST.unfinished + letters * COST.letterToCome;
  }
  if (typed.length < SHORTEST_WITH_MISTAKE) return Infinity;
  const mistakes = mistakesBetween(typed, sound);
  const typedBones = bonesOf(typed);
  const hasBones = typedBones.length >= FEWEST_BONES;
  const isHeard = hasBones && typedBones === bones;
  if (isHeard || mistakes === 1) {
    return (
      (isHeard ? COST.mistakeOfHearing : COST.mistake) +
      (mistakes - 1) * COST.anotherMistake +
      (typed.length < 6 ? COST.short : 0)
    );
  }
  return hasBones && bones.startsWith(typedBones) ? COST.unfinishedWithMistakes : Infinity;
}

/** "В. Търново" needs a name whose first word begins like that. */
function costOfBefore(shortened: Reading['before'], { before }: Candidate): number {
  if (shortened.length === 0) return before === '' ? 0 : COST.end;
  const [first = []] = shortened;
  return before !== '' && first.some((sound) => before.startsWith(sound)) ? 0 : Infinity;
}

/** An area as it sounds, whole and from each of its words on: Търново is enough. */
function endsOf(area: string): string[] {
  const words = area.split(/[\s\p{Pd}()]+/u);
  return words.map((_, start) => soundOf(words.slice(start).join(' '), 'bg'));
}

function isWithin(typed: readonly string[], areas: readonly string[]): boolean {
  return typed.some((sound) => areas.some((area) => isSameArea(sound, area)));
}

/** "Вид", "Видин" and "Видинско" are all Видин. */
function isSameArea(typed: string, area: string): boolean {
  if (area.startsWith(typed)) return true;
  const stem = typed.replace(/s?k(?:o|i|ia|a)$/u, '');
  if (stem === typed) return typed.length > 4 && mistakesBetween(typed, area) === 1;
  const changed = [...stem].findIndex((letter, at) => letter !== area[at]);
  const same = changed === -1 ? stem.length : changed;
  if (same < 3) return false;
  // "Старозагорско" has another vowel in its middle; "врачанско" and "Враца" share only "вра".
  return bonesOf(stem) === bonesOf(area) || (stem.length - same <= 4 && area.length - same <= 3);
}
