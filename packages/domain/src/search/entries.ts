import type { NameLanguage } from '../orthography/sound.ts';
import type { SettlementKind, SettlementStatus } from '../places/catalogue.ts';
import { soundOf } from '../orthography/sound.ts';
import { bonesOf, withoutOne } from './likeness.ts';

/** What the index of names keeps of one name, so that it is found whole, begun or misspelled. */
export interface SearchEntry {
  readonly sound: string;
  /**
   * How the words before it sound, if this is only the end of a name: many know Велико Търново as
   * Търново. Empty for a whole name.
   */
  readonly before: string;
  readonly bones: string;
  /** See withoutOne. */
  readonly nearly: readonly string[];
}

export function searchEntries(name: string, language: NameLanguage): SearchEntry[] {
  const words = name.split(/[\s\p{Pd}]+/u);
  // Bulgarians shorten names of several words, and only such names need to be found by their end.
  const starts = language === 'bg' ? words.keys() : [0];
  return [...starts].flatMap((start) => {
    const sound = soundOf(words.slice(start).join(' '), language);
    if (sound.length < SHORTEST_END && start > 0) return [];
    const before = soundOf(words.slice(0, start).join(' '), language);
    return { sound, before, bones: bonesOf(sound), nearly: withoutOne(sound) };
  });
}

const SHORTEST_END = 3;

/** Of two places that fit as well, people mean the one that more of them know. */
export interface Known {
  readonly name: string;
  readonly kind: SettlementKind;
  readonly status: SettlementStatus;
  readonly municipality: string | undefined;
  readonly region: string | undefined;
  readonly isAbroad: boolean;
}

/** How far down a list of equals a place belongs: 0 for the centre of a region. */
export function obscurityOf(place: Known): number {
  return ofItsKind(place) + (place.status === 'existing' ? 0 : 10);
}

function ofItsKind({ name, kind, municipality, region, isAbroad }: Known): number {
  if (isAbroad && kind === 'town') return name === municipality ? 25 : 30;
  if (isAbroad) return 40;
  // The region of the capital is called "София (столица)".
  if (name === region || region === `${name} (столица)`) return kind === 'town' ? 0 : 30;
  if (name === municipality) return 10;
  return kind === 'town' ? 20 : 30;
}
