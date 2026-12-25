import { NAME_LANGUAGES, type NameLanguage } from '../orthography/sound.ts';
import type { NameFact } from './corrections.ts';
import type { Point } from './near.ts';

/**
 * What another name of a place can be: an older one, one that only the people there use, or what it is
 * called in another language. In Bulgaria the state writes no language that we would have to name.
 */
export function kindsOfNames(state: NameLanguage | null): Pick<NameFact, 'kind' | 'language'>[] {
  const own = NAME_LANGUAGES.filter((language) => language === 'bg' || language === state);
  const others = NAME_LANGUAGES.filter((language) => !own.includes(language));
  return [
    ...own.flatMap((language) => [
      { kind: 'former', language } as const,
      { kind: 'local', language } as const,
    ]),
    ...others.map((language) => ({ kind: 'foreign', language }) as const),
  ];
}

/** "42.8667, 25.4833", as the maps in our telephones write a place. That is right to ten metres. */
export const writePoint = ({ latitude, longitude }: Point): string =>
  `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

/** Two numbers, with a point or a Bulgarian comma in them, and what people put between two numbers. */
const TWO_NUMBERS =
  /^(?<latitude>\d{1,2}[.,]\d{1,20})°?(?:\s*[,;]\s*|\s+)(?<longitude>\d{1,2}[.,]\d{1,20})°?$/u;

/** The place that somebody has copied from a map. Whether it is anywhere near Bulgaria is not asked. */
export function readPoint(written: string): Point | undefined {
  const { latitude = '', longitude = '' } = TWO_NUMBERS.exec(written.trim())?.groups ?? {};
  if (latitude === '') return undefined;
  /** To the metre, because nobody knows better where a village is. */
  const read = (number: string) => Number(Number(number.replace(',', '.')).toFixed(5));
  return { latitude: read(latitude), longitude: read(longitude) };
}
