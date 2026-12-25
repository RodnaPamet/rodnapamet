import { faultsOfAbroad, faultsOfNames, namedAbroad } from '@rodnapamet/domain';
import { readAnswers, writeQuestions } from './abroad/answers.ts';
import { AREAS, LANDS } from './abroad/areas.ts';
import { changesAbroad, SOURCES_OF_NAMES, textOfAbroad } from './abroad/file.ts';
import { makeAbroad } from './abroad/make.ts';
import { makeNamesAbroad } from './abroad/names.ts';
import { OUR_CORRECTIONS } from './abroad/ours.ts';
import { keep, readList } from './lists.ts';
import { changesIn, textOfNames } from './names/file.ts';

const args = process.argv.slice(2);
const wish = args.find((arg) => arg.startsWith('--'));
const [folder, ...others] = args.filter((arg) => arg !== wish);

if (folder === undefined || others.length > 0 || !['--ask', '--write', undefined].includes(wish)) {
  console.error(
    'Usage: pnpm places-abroad <folder with the answers of Wikidata> [--ask | --write]',
  );
  process.exitCode = 2;
} else if (wish === '--ask') {
  const count = writeQuestions(folder, AREAS, new Date().toISOString().slice(0, 10));
  console.log(`${count} questions are in ${folder}. docs/places.md says how to send them.`);
} else {
  importFrom(folder, wish === '--write');
}

function importFrom(from: string, isWriting: boolean): void {
  const answers = readAnswers(from, AREAS);
  const before = readList('abroad');
  const ours = { lands: LANDS, areas: AREAS, ...OUR_CORRECTIONS };
  const made = makeAbroad(answers, ours, before?.settlements ?? []);
  const names = makeNamesAbroad(answers.names, made.catalogue, ours);
  const faults = [
    ...faultsOfAbroad(made.catalogue),
    ...faultsOfNames(names, namedAbroad(made.catalogue)),
  ];
  if (faults.length > 0) throw new Error(`The list is not right:\n${faults.join('\n')}`);
  console.log(changesAbroad(before, made, names));
  console.log(changesIn(readList('namesAbroad')?.names ?? [], names));
  const abroad = textOfAbroad(made.catalogue);
  const namesAbroad = textOfNames({ sources: SOURCES_OF_NAMES, names });
  console.log(keep(isWriting, { abroad, namesAbroad }));
}
