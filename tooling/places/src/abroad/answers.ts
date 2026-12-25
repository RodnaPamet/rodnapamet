import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { NameLanguage } from '@rodnapamet/domain';
import { readCsv } from '../names/tables.ts';
import { yearOf } from '../names/wikidata.ts';
import type { WrittenArea } from './areas.ts';
import { questionsFor } from './questions.ts';

/** What Wikidata says about one thing that lies in our areas. */
export interface AnswerAboutPlace {
  readonly wikidata: string;
  /** The title of its article in the Bulgarian Wikipedia. */
  readonly title: string;
  readonly kinds: readonly string[];
  /** The units of Wikidata in which it lies. */
  readonly units: readonly string[];
  readonly latitude: number;
  readonly longitude: number;
}

export interface AnswerAboutName {
  readonly wikidata: string;
  readonly name: string;
  readonly language: NameLanguage;
  readonly from: 'label' | 'alias' | 'native' | 'official';
  readonly since?: number;
  readonly until?: number;
}

export interface Answers {
  /** The day on which Wikidata was asked. */
  readonly askedOn: string;
  readonly places: readonly AnswerAboutPlace[];
  readonly names: readonly AnswerAboutName[];
}

const DAY = 'asked-on.txt';

/** Puts the questions into the folder. Another program sends them, as docs/places.md says. */
export function writeQuestions(folder: string, areas: readonly WrittenArea[], day: string): number {
  const questions = Object.entries(questionsFor(areas));
  for (const [name, question] of questions) writeFileSync(path.join(folder, name), question);
  writeFileSync(path.join(folder, DAY), `${day}\n`);
  return questions.length;
}

/** Reads the answers, which lie beside the questions. */
export function readAnswers(folder: string, areas: readonly WrittenArea[]): Answers {
  const questions = Object.entries(questionsFor(areas));
  const read = (name: string) => readFileSync(path.join(folder, name), 'utf8');
  for (const [name, question] of questions) {
    if (read(name) !== question) {
      throw new Error(`${name} is no longer what we ask. Write the questions again with --ask.`);
    }
  }
  const answersTo = (what: string) =>
    questions
      .filter(([name]) => name.startsWith(what))
      .map(([name]) => path.join(folder, name.replace(/rq$/u, 'csv')));
  return {
    askedOn: read(DAY).trim(),
    places: placesIn(answersTo('places-')),
    names: namesIn(answersTo('names-')),
  };
}

/** Wikidata gives one row for each kind, unit and point of a place. */
function placesIn(files: readonly string[]): AnswerAboutPlace[] {
  const rows = files.flatMap((file) => readCsv(file, ['place', 'unit', 'title', 'kind', 'point']));
  return [...Map.groupBy(rows, ({ place }) => idIn(place))].flatMap(([wikidata, same]) => {
    const point = same.map((row) => pointIn(row.point)).find((one) => one !== undefined);
    const [first] = same;
    return first && point
      ? [
          {
            ...{ wikidata, title: first.title, ...point },
            kinds: [...new Set(same.map(({ kind }) => idIn(kind)))],
            units: [...new Set(same.map(({ unit }) => idIn(unit)))],
          },
        ]
      : [];
  });
}

function namesIn(files: readonly string[]): AnswerAboutName[] {
  return files
    .flatMap((file) => readCsv(file, ['place', 'name', 'language', 'from', 'since', 'until']))
    .map(({ place, since, until, ...row }) => ({
      ...(row as Pick<AnswerAboutName, 'name' | 'language' | 'from'>),
      ...{ wikidata: idIn(place), ...yearOf('since', since), ...yearOf('until', until) },
    }));
}

/** Things are written like http://www.wikidata.org/entity/Q1012. */
const idIn = (address: string) => address.slice(address.lastIndexOf('/') + 1);

/** Points are written like Point(24.75 41.15). Another planet stands before them, if it is another. */
function pointIn(written: string) {
  const [, longitude, latitude] = /^Point\((-?[\d.]+) (-?[\d.]+)\)$/u.exec(written) ?? [];
  return longitude === undefined || latitude === undefined
    ? undefined
    : { latitude: rounded(latitude), longitude: rounded(longitude) };
}

/** Five digits are one metre. */
const rounded = (degrees: string) => Number(Number(degrees).toFixed(5));
