import { MAP_FRAME, MAP_ZOOMS } from '@rodnapamet/ui/map-look';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readList } from './lists.ts';
import { filesOf } from './map/files.ts';
import { groundOf } from './map/ground.ts';
import { readNature } from './map/nature.ts';
import { readOfficial } from './official.ts';

/** Everything in here is made by this command. */
const FOLDER = 'apps/web/public/map';

const args = process.argv.slice(2);
const wish = args.find((arg) => arg.startsWith('--'));
const [folder, ...others] = args.filter((arg) => arg !== wish);

if (folder === undefined || others.length > 0 || !['--write', undefined].includes(wish)) {
  console.error('Usage: pnpm map-files <folder with the files of the institute> [--write]');
  process.exitCode = 2;
} else {
  draw(folder, wish === '--write');
}

function draw(from: string, isWriting: boolean): void {
  const [catalogue, abroad] = [readList('places'), readList('abroad')];
  if (!catalogue || !abroad) throw new Error('The lists of places come first: docs/places.md.');
  const nature = readNature(path.join(from, 'nature'), MAP_FRAME);
  const ground = groundOf(readOfficial(from).municipalities, nature);
  const files = filesOf(ground, { catalogue, abroad, frame: MAP_FRAME, zooms: MAP_ZOOMS });

  const size = files.reduce((sum, { bytes }) => sum + bytes.length, 0);
  console.log(`${files.length} files with ${Math.round(size / 1000)} kB together.`);
  if (!isWriting) {
    console.log(`Nothing is written. Add --write to put them into ${FOLDER}.`);
    return;
  }
  const target = path.join(process.cwd(), FOLDER);
  rmSync(target, { recursive: true, force: true });
  for (const { name, bytes } of files) {
    const file = path.join(target, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
  console.log(`Written to ${FOLDER}.`);
}
