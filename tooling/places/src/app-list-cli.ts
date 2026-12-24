import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalogue } from '@rodnapamet/domain';
import { matchAppList, reportOf, type AppPlace } from './app-list.ts';

const [file, ...others] = process.argv.slice(2);

if (file === undefined || others.length > 0) {
  console.error('Usage: node tooling/places/src/app-list-cli.ts <Mesta.json of the old app>');
  process.exitCode = 2;
} else {
  const read = (from: string): unknown =>
    JSON.parse(readFileSync(from, 'utf8').replace(/^\uFEFF/u, ''));
  const catalogue = path.join(process.cwd(), 'packages/db/data/places.json');
  console.log(reportOf(matchAppList(read(file) as AppPlace[], read(catalogue) as Catalogue)));
}
