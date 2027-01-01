import type { AccountCopy } from '@rodnapamet/contracts';
import {
  copyOf,
  type CopiedField,
  type CopiedTable,
  type Database,
  type SignedIn,
} from '@rodnapamet/db';
import type { PlaceChanges, Purpose, TextChange } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { writeDown } from '../audit.ts';
import type { Clock } from '../clock.ts';
import { textOf } from '../consent/texts.ts';
import { changesInWords, linesInWords, type ChangeTexts, type LineTexts } from './changes.ts';
import { dayIn, minuteIn, type Language } from './day.ts';
import { refuseStale } from './fresh.ts';
import { hold } from './own-account.ts';

/** How the copy names a table, its columns and the words that can stand in them. */
interface TableTexts {
  readonly title: string;
  readonly columns: Readonly<Record<string, string>>;
  readonly words?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}
export interface CopyTexts {
  readonly yes: string;
  readonly no: string;
  readonly changes: ChangeTexts;
  readonly lines: LineTexts;
  /** In the order in which they stand in the copy. */
  readonly tables: Readonly<Record<string, TableTexts>>;
}
const TEXTS: Readonly<Record<Language, CopyTexts>> = { bg: bg.copy, en: en.copy };

export interface CopyTools {
  readonly database: Pick<Database, 'withSystem' | 'withViewer'>;
  readonly clock: Clock;
}

/**
 * Everything that we keep about a member, for them to read and to take elsewhere. Each value stands in
 * it twice: as we keep it, and as one reads it. It shows all at once what the pages of the profile show
 * one by one, so it needs a fresh sign-in, and it is written down that it was made.
 */
export async function copyOwn(
  { member, session }: SignedIn,
  language: Language,
  { database, clock }: CopyTools,
): Promise<AccountCopy> {
  const now = clock.now();
  const tables = await database.withSystem(
    'Make a copy of what we keep about a member',
    async (tx) => {
      const held = await hold(tx, member.id);
      await refuseStale(tx, session, now);
      return copyOf(tx, held, 'member');
    },
  );
  await writeDown(database, member, { action: 'copy' });
  return { madeAt: now.toISOString(), sections: sectionsOf(tables, language) };
}

/** What we do not have is not there, so that nobody reads through empty headings. */
export function sectionsOf(
  tables: readonly CopiedTable[],
  language: Language,
): AccountCopy['sections'] {
  const texts = TEXTS[language];
  return Object.entries(texts.tables).flatMap(([name, { title }]) => {
    const found = tables.find(({ table }) => table === name);
    if (!found || found.rows.length === 0) return [];
    const entries = found.rows.map((row) => row.map((field) => readable(field, row, language)));
    return [{ name, title, more: found.more, entries }];
  });
}

function readable(field: CopiedField, row: readonly CopiedField[], language: Language) {
  const { table, column, value } = field;
  return {
    name: `${table}.${column}`,
    title: TEXTS[language].tables[table]?.columns[column] ?? column,
    value,
    text: agreedText(field, row) ?? wordsFor(field, language),
  };
}

function wordsFor({ table, column, as, value }: CopiedField, language: Language): string {
  const text = String(value);
  const { yes, no, changes, lines, tables } = TEXTS[language];
  const named = (word: string) => tables[table]?.words?.[column]?.[word] ?? word;
  switch (as) {
    case 'text':
    case 'number':
      return text;
    case 'moment':
      return minuteIn(language, new Date(text));
    case 'day':
      return dayIn(language, new Date(text));
    case 'yesOrNo':
      return value === true ? yes : no;
    case 'word':
      return named(text);
    case 'words':
      return (JSON.parse(text) as string[]).map(named).join(', ');
    case 'changes':
      return changesInWords(JSON.parse(text) as PlaceChanges, changes, language);
    case 'lines':
      return linesInWords(JSON.parse(text) as TextChange[], lines);
  }
}

/** For the number of a text the text itself, in the language in which the member agreed to it. */
function agreedText({ table, column, value }: CopiedField, row: readonly CopiedField[]) {
  if (table !== 'consent' || column !== 'text_version') return undefined;
  const of = (name: string) => row.find((field) => field.table === table && field.column === name);
  // The database keeps only these words in the two columns.
  const purpose = of('purpose')?.value as Purpose;
  const language = of('language')?.value as Language;
  return textOf(purpose, language, Number(value));
}
