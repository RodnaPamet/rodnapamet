import type { Catalogue, CatalogueAbroad } from '@rodnapamet/domain';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { NamesFile } from './names/file.ts';

/** The lists that the tools make and the database reads. */
interface Lists {
  readonly places: Catalogue;
  readonly names: NamesFile;
  readonly abroad: CatalogueAbroad;
  readonly namesAbroad: NamesFile;
}

const FILES: Readonly<Record<keyof Lists, string>> = {
  places: 'packages/db/data/places.json',
  names: 'packages/db/data/place-names.json',
  abroad: 'packages/db/data/places-abroad.json',
  namesAbroad: 'packages/db/data/place-names-abroad.json',
};

/**
 * The first import finds no list. Any other trouble with the file is refused: without the list of
 * before, every place would get a new id.
 */
export function readList<Name extends keyof Lists>(name: Name): Lists[Name] | undefined {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), FILES[name]), 'utf8')) as Lists[Name];
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

/** Writes the new lists only if the person has asked for it, and says what happened to them. */
export function keep(isWriting: boolean, texts: Partial<Record<keyof Lists, string>>): string {
  const files = Object.entries(texts).map(
    ([name, text]) => [FILES[name as keyof Lists], text] as const,
  );
  const names = files.map(([file]) => file).join(' and ');
  if (!isWriting) return `\nNothing is written. Add --write to change ${names}.`;
  for (const [file, text] of files) writeFileSync(path.join(process.cwd(), file), text);
  return `\nWritten to ${names}.`;
}

/** One item on each line, so that a change is a readable one. */
export function inLines(name: string, items: readonly unknown[]): string {
  const lines = items.map((item) => `    ${JSON.stringify(item)}`);
  return `  ${JSON.stringify(name)}: [\n${lines.join(',\n')}\n  ]`;
}
