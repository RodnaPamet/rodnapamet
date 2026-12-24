import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalogue } from '@rodnapamet/domain';
import { differenceOf } from './difference.ts';
import { textOf } from './file.ts';
import { makeCatalogue } from './make.ts';
import { readOfficial } from './official.ts';

const FILE = 'packages/db/data/places.json';

const args = process.argv.slice(2);
const isWriting = args.includes('--write');
const [folder, ...others] = args.filter((arg) => arg !== '--write');

if (folder === undefined || others.length > 0) {
  console.error('Usage: pnpm places <folder with the official files> [--write]');
  process.exitCode = 2;
} else {
  const file = path.join(process.cwd(), FILE);
  const before = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as Catalogue)
    : undefined;
  const after = makeCatalogue(readOfficial(folder), before);
  console.log(differenceOf(before, after));
  if (isWriting) {
    writeFileSync(file, textOf(after));
    console.log(`\nWritten to ${FILE}.`);
  } else {
    console.log(`\nNothing is written. Add --write to change ${FILE}.`);
  }
}
