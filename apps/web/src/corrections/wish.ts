import type { CorrectionWish, OpenedPlacePage } from '@rodnapamet/contracts';
import {
  canBeNameOf,
  FACT_SOURCE_LENGTH,
  HISTORY_LENGTH,
  readPoint,
  writePoint,
} from '@rodnapamet/domain';
import type { Name, What } from './words.ts';

/** A name in the form: as it stands on the page, crossed out, or with fields to change it. */
export type Row =
  | {
      readonly key: number;
      readonly was: Name;
      readonly state: 'kept' | 'removed';
      /** Its fields were open a moment ago. */
      readonly isClosed?: true;
    }
  | { readonly key: number; readonly was: Name | undefined; readonly state: 'open' };

const ROW_FIELDS = ['name', 'what', 'since', 'until'] as const;
type RowField = (typeof ROW_FIELDS)[number];

/** Called as the server calls them, so that it can say which one is wrong. */
const NAMES = 'facts.names';
const HISTORY = 'facts.history.text';
export const FIELDS = {
  ours: 'facts.ours',
  names: NAMES,
  text: HISTORY,
  from: 'facts.history.source',
  point: 'facts.point',
  all: 'facts',
  source: 'source',
} as const;

export const fieldOf = (field: RowField, { key }: Pick<Row, 'key'>): string => `${field}-${key}`;

/** All fields in the order in which they stand. */
export const fieldsOf = (rows: readonly Row[]): readonly string[] => [
  FIELDS.ours,
  ...rows.flatMap((row) => ROW_FIELDS.map((field) => fieldOf(field, row))),
  ...[NAMES, HISTORY, FIELDS.from, FIELDS.point, FIELDS.all, FIELDS.source],
];

const stay = (rows: readonly Row[]) => rows.filter((row) => row.state !== 'removed');

/** The field that the server means: it counts the names that it was sent. */
export function fieldMeant(name: string, rows: readonly Row[]): string {
  if (name === 'facts.history') return HISTORY;
  const { index, part } =
    /^facts\.names\.(?<index>\d+)\.(?<part>[a-z]+)$/u.exec(name)?.groups ?? {};
  const row = stay(rows)[Number(index)];
  if (row === undefined) return name;
  return fieldOf(ROW_FIELDS.find((field) => field === part) ?? 'what', row);
}

/** What a choice sends, as "former bg". */
export const choiceOf = ({ kind, language }: What): string => `${kind} ${language}`;

/** What the page would say after the correction, or the fields that cannot be so. */
export function readWish(
  entries: FormData,
  { page, rows, year }: { page: OpenedPlacePage; rows: readonly Row[]; year: number },
): CorrectionWish | string[] {
  // Every field of this form is a text, and the one that not every page has is then empty.
  const read = (field: string) => ((entries.get(field) ?? '') as string).trim();
  const readYear = (field: string) => {
    const written = read(field);
    if (written === '') return null;
    return /^\d{4}$/u.test(written) ? Number(written) : Number.NaN;
  };
  const wrong: string[] = [];

  const { language, facts } = page;
  // Only of some places is it ours to say what they are called.
  const ours = facts.ours === null ? null : read(FIELDS.ours);
  const place = { name: ours ?? page.place.name, ...(language !== null && { language }) };

  const names = stay(rows).map((row): Name => {
    if (row.state !== 'open') return row.was;
    // The choices are the ones that "choiceOf" made.
    const [kind, language] = read(fieldOf('what', row)).split(' ') as [
      Name['kind'],
      Name['language'],
    ];
    const what = { name: read(fieldOf('name', row)), kind, language };
    const since = readYear(fieldOf('since', row));
    const until = readYear(fieldOf('until', row));
    const begun = { ...what, ...(since !== null && { since }) };
    if (!canBeNameOf(place, what, year)) wrong.push(fieldOf('name', row));
    else if (!canBeNameOf(place, begun, year)) wrong.push(fieldOf('since', row));
    else if (until !== null && !canBeNameOf(place, { ...begun, until }, year)) {
      wrong.push(fieldOf('until', row));
    }
    return { ...what, since, until };
  });
  const isTwice = ({ name, language }: Name) =>
    names.filter((other) => other.name === name && other.language === language).length > 1;
  stay(rows).forEach((row, index) => {
    const name = names[index];
    if (row.state === 'open' && name && isTwice(name)) wrong.push(fieldOf('name', row));
  });

  const [text, from] = [read(FIELDS.text), read(FIELDS.from)];
  const history = text === '' && from === '' ? null : { text, source: from };
  if (history && text.length < HISTORY_LENGTH.min) wrong.push(FIELDS.text);
  if (history && from.length < FACT_SOURCE_LENGTH.min) wrong.push(FIELDS.from);

  const written = read(FIELDS.point);
  // The field shows it rounded, and whoever leaves it alone has not moved the place.
  const isAsBefore = page.facts.point !== null && written === writePoint(page.facts.point);
  const point = isAsBefore ? page.facts.point : readPoint(written);
  if (!point && written !== '') wrong.push(FIELDS.point);

  const source = read(FIELDS.source);
  if (source.length < FACT_SOURCE_LENGTH.min) wrong.push(FIELDS.source);

  if (wrong.length > 0) return wrong;
  return { version: page.version, facts: { ours, point: point ?? null, names, history }, source };
}
