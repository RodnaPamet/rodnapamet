import { faultsOfNames } from '@rodnapamet/domain';
import path from 'node:path';
import { keep, readList } from './lists.ts';
import { changesIn, SOURCES, textOfNames } from './names/file.ts';
import { readGeoNames } from './names/geonames.ts';
import { makeNames } from './names/make.ts';
import { OURS } from './names/ours.ts';
import { readWikidata } from './names/wikidata.ts';

const args = process.argv.slice(2);
const isWriting = args.includes('--write');
const [folder, ...others] = args.filter((arg) => arg !== '--write');

if (folder === undefined || others.length > 0) {
  console.error('Usage: pnpm place-names <folder with the lists of names> [--write]');
  process.exitCode = 2;
} else {
  const catalogue = readList('places');
  if (!catalogue) throw new Error('There is no list of places yet. Make it with "pnpm places".');
  const names = makeNames(catalogue, {
    geo: readGeoNames(path.join(folder, 'geonames')),
    ...readWikidata(path.join(folder, 'wikidata')),
    ours: OURS,
  });
  const faults = faultsOfNames(names, catalogue);
  if (faults.length > 0) throw new Error(`The names are not right:\n${faults.join('\n')}`);
  console.log(changesIn(readList('names')?.names ?? [], names));
  const sources = [SOURCES.geonames, SOURCES.wikidata];
  console.log(keep(isWriting, { names: textOfNames({ sources, names }) }));
}
