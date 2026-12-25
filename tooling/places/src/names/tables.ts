import { readFileSync } from 'node:fs';

/** The rows of a file whose cells stand between tabs, as GeoNames makes them. */
export function readTabs(file: string): string[][] {
  return linesOf(file).map((line) => line.split('\t'));
}

/** The rows of a file of Wikidata. A cell with a comma or a quote in it stands in quotes. */
export function readCsv<Column extends string>(
  file: string,
  columns: readonly Column[],
): Record<Column, string>[] {
  const [head, ...rows] = linesOf(file).map(cellsOf);
  if (head?.join() !== columns.join()) {
    throw new Error(`${file} should have the columns ${columns.join()}.`);
  }
  return rows.map(
    (cells) =>
      Object.fromEntries(columns.map((column, at) => [column, cells[at] ?? ''])) as Record<
        Column,
        string
      >,
  );
}

function linesOf(file: string): string[] {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/u)
    .filter((line) => line !== '');
}

function cellsOf(line: string): string[] {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/gu)].map(
    ([, quoted, plain]) => quoted?.replaceAll('""', '"') ?? plain ?? '',
  );
}
