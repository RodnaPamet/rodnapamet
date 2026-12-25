import { differenceOf } from './difference.ts';
import { textOf } from './file.ts';
import { keep, readList } from './lists.ts';
import { makeCatalogue } from './make.ts';
import { readOfficial } from './official.ts';

const args = process.argv.slice(2);
const isWriting = args.includes('--write');
const [folder, ...others] = args.filter((arg) => arg !== '--write');

if (folder === undefined || others.length > 0) {
  console.error('Usage: pnpm places <folder with the official files> [--write]');
  process.exitCode = 2;
} else {
  const before = readList('places');
  const after = makeCatalogue(readOfficial(folder), before);
  console.log(differenceOf(before, after));
  console.log(keep(isWriting, { places: textOf(after) }));
}
