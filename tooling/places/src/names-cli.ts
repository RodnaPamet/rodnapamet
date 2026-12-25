import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { faultsOfNames, type Catalogue } from '@rodnapamet/domain';
import { changesIn, textOfNames, type NamesFile } from './names/file.ts';
import { readGeoNames } from './names/geonames.ts';
import { makeNames } from './names/make.ts';
import { OURS } from './names/ours.ts';
import { readWikidata } from './names/wikidata.ts';

const PLACES = 'packages/db/data/places.json';
const FILE = 'packages/db/data/place-names.json';

const args = process.argv.slice(2);
const isWriting = args.includes('--write');
const [folder, ...others] = args.filter((arg) => arg !== '--write');

if (folder === undefined || others.length > 0) {
  console.error('Usage: pnpm place-names <folder with the lists of names> [--write]');
  process.exitCode = 2;
} else {
  const file = path.join(process.cwd(), FILE);
  const catalogue = JSON.parse(readFileSync(path.join(process.cwd(), PLACES), 'utf8')) as Catalogue;
  const names = makeNames(catalogue, {
    geo: readGeoNames(path.join(folder, 'geonames')),
    ...readWikidata(path.join(folder, 'wikidata')),
    ours: OURS,
  });
  const faults = faultsOfNames(names, catalogue);
  if (faults.length > 0) throw new Error(`The names are not right:\n${faults.join('\n')}`);
  console.log(changesIn(readBefore(file), names));
  if (isWriting) {
    writeFileSync(file, textOfNames(names));
    console.log(`\nWritten to ${FILE}.`);
  } else {
    console.log(`\nNothing is written. Add --write to change ${FILE}.`);
  }
}

/** The first time there is no list. */
function readBefore(file: string): NamesFile['names'] {
  try {
    return (JSON.parse(readFileSync(file, 'utf8')) as NamesFile).names;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
    throw error;
  }
}
