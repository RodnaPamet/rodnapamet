import type { CorrectionWish } from '@rodnapamet/contracts';
import { filled } from '../forms/filled.ts';

/** What another name of a place is and was. */
export type Name = CorrectionWish['facts']['names'][number];
/** What such a name is, without the name itself. */
export type What = Pick<Name, 'kind' | 'language'>;

/** Whether what stands behind the "#" can be the number of a place. */
export const isPlaceNumber = (text: string): boolean => /^[1-9]\d{0,8}$/u.test(text);

export interface NameWords {
  /** "По-старо име", "Местно име", and "Име" before the language. */
  readonly kinds: Readonly<Record<Name['kind'], string>>;
  /** "на турски" */
  readonly languages: Readonly<Record<Name['language'], string>>;
  /** "от {year}" */
  readonly since: string;
  readonly until: string;
}

/** "По-старо име" or "Име на турски" */
export const whatInWords = ({ kind, language }: What, { kinds, languages }: NameWords): string =>
  language === 'bg' ? kinds[kind] : `${kinds[kind]} ${languages[language]}`;

/** "По-старо име, от 1880 до 1934" */
export function aboutName({ since, until, ...what }: Omit<Name, 'name'>, words: NameWords): string {
  const years = [
    ...(since === null ? [] : [filled(words.since, { year: since })]),
    ...(until === null ? [] : [filled(words.until, { year: until })]),
  ];
  return [whatInWords(what, words), ...(years.length > 0 ? [years.join(' ')] : [])].join(', ');
}

/** "Тревненци (по-старо име, от 1880 до 1934)" */
export function nameInWords({ name, ...rest }: Name, words: NameWords): string {
  const about = aboutName(rest, words);
  return `${name} (${about.charAt(0).toLowerCase()}${about.slice(1)})`;
}
