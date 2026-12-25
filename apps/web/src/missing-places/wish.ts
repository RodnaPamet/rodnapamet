import type { MissingPlaceWish } from '@rodnapamet/contracts';
import {
  containsEgn,
  FACT_SOURCE_LENGTH,
  HISTORY_LENGTH,
  readPoint,
  wrongOfMissing,
} from '@rodnapamet/domain';

/** In the order in which they stand in the form. */
export const FIELDS = ['name', 'kind', 'status', 'near', 'point', 'history', 'source'];

const isGood = (text: string, { min }: { readonly min: number }) =>
  text.length >= min && !containsEgn(text);

/** What is written there, or the names of the fields that hold a mistake. */
export function wishIn(
  entries: FormData,
  /** The number of the nearest place, once it has been chosen. */
  near: string | undefined,
): MissingPlaceWish | readonly string[] {
  // None of the fields holds a file.
  const read = (field: string) => (entries.get(field) as string).trim();
  const name = read('name');
  // The two lists offer only what may stand there.
  const kind = read('kind') as MissingPlaceWish['kind'];
  const status = read('status') as MissingPlaceWish['status'];
  const written = read('point');
  const point = written === '' ? null : readPoint(written);
  const history = read('history');
  const source = read('source');

  const wrong = new Set<string>(wrongOfMissing({ name, status, point: point ?? null }, null));
  if (point === undefined) wrong.add('point');
  if (history !== '' && !isGood(history, HISTORY_LENGTH)) wrong.add('history');
  if (!isGood(source, FACT_SOURCE_LENGTH)) wrong.add('source');
  if (point === undefined || near === undefined || wrong.size > 0) {
    return near === undefined ? [...wrong, 'near'] : [...wrong];
  }
  return { name, kind, status, near, point, history: history === '' ? null : history, source };
}
