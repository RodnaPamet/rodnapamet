import { containsEgn } from '../privacy/egn.ts';

/** Counted as JavaScript counts. The longest is far more than anybody types, and quickly hashed. */
export const PASSWORD_LENGTH = { min: 10, max: 200 } as const;

/** What lies side by side on keyboards or in the alphabet. */
const ROWS = [
  '01234567890',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
  'абвгдежзийклмнопрстуфхцчшщъьюя',
  // The two Bulgarian keyboards: by sound and by the standard.
  'чявертъуиопшщ',
  'асдфгхйкл',
  'зьцжбнм',
  'уеишщксдзц',
  'ьяаожгтнвм',
  'юйъэфхпрлб',
].flatMap((row) => [row, [...row].toReversed().join('')]);
const SHORTEST_RUN = 4;

const OUR_NAMES = ['rodnapamet', 'роднапамет', 'родна', 'памет'];
const SHORTEST_NAME = 3;

/** So many characters have to be left when everything that is easy to guess is taken away. */
const LEAST_LEFT = 6;
const LEAST_DIFFERENT = 5;

/**
 * Whether somebody who knows only the address would soon try this password. The most common passwords
 * of all are a longer list, which packages/core has.
 */
export function isGuessable(password: string, email: string): boolean {
  const text = password.toLowerCase();
  // A telephone number, a date or an ЕГН. Too many people know them, and an ЕГН is never kept.
  if (/^[\d\s()+./-]+$/u.test(text) || containsEgn(text)) return true;
  if (new Set(text).size < LEAST_DIFFERENT) return true;
  const names = email
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((name) => name.length >= SHORTEST_NAME);
  return leftOf(text, [...OUR_NAMES, ...names]) < LEAST_LEFT;
}

/** How many characters are neither part of a name nor of a run along the keyboard. */
function leftOf(text: string, names: readonly string[]): number {
  let left = 0;
  let at = 0;
  while (at < text.length) {
    const rest = text.slice(at);
    const known = Math.max(
      ...names.map((name) => (rest.startsWith(name) ? name.length : 0)),
      ...ROWS.map((row) => runOf(rest, row)),
    );
    if (known === 0) left += 1;
    at += Math.max(known, 1);
  }
  return left;
}

/** How far the text follows the row from any place in it. */
function runOf(text: string, row: string): number {
  const start = row.indexOf(text.charAt(0));
  if (start < 0) return 0;
  let length = 0;
  while (length < text.length && text.charAt(length) === row.charAt(start + length)) length += 1;
  return length >= SHORTEST_RUN ? length : 0;
}
