import type { OpenedText } from '@rodnapamet/contracts';
import { clockOf } from '@rodnapamet/domain';
import { filled } from '../forms/filled.ts';

/** What is said about a page of a book, and about ten minutes of a recording, which the archive keeps like one. */
export type PageWords = Readonly<
  Record<'name' | 'rules' | 'back' | 'on' | 'checked' | 'text' | 'whole' | 'wrong' | 'read', string>
>;

export interface SoundWords extends PageWords {
  /** About a line whose time does not belong on the page. */
  readonly stray: string;
}

/** What a page is called among all others: "Песни, страница 12" or "Разговор, част 1, от 0:00 до 10:00". */
export const nameOf = (
  names: Readonly<Record<'page' | 'sound', string>>,
  title: string,
  { number, sound }: Pick<OpenedText, 'number' | 'sound'>,
): string =>
  sound
    ? filled(names.sound, { title, ...sound, from: clockOf(sound.from), to: clockOf(sound.to) })
    : filled(names.page, { title, number });

/** How much of a line is enough to recognise it. */
const BEGINNING = 40;

/** How a line of a text begins. Nobody counts the lines of a field. */
export function beginningOf(text: string, line: number): string {
  const whole = text.split('\n')[line - 1] ?? '';
  return whole.length > BEGINNING ? `${whole.slice(0, BEGINNING).trimEnd()}…` : whole;
}
