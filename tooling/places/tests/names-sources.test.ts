import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Settlement } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { readGeoNames, settlementOf } from '../src/names/geonames.ts';
import { readWikidata } from '../src/names/wikidata.ts';
import { newFolder } from './world.ts';

function folderWith(files: Readonly<Record<string, string>>): string {
  const folder = newFolder();
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(folder, name), text);
  return folder;
}

const row = (...cells: (string | number)[]) => `${cells.join('\t')}\n`;

describe('readGeoNames', () => {
  it('reads the populated places with all their names', () => {
    const folder = folderWith({
      'places.txt':
        row(1, 'Klyuch', 'Kljuch', 'Клуч', 41.36, 23.02, 'P', 'PPL') +
        row(2, 'Struma', 'Struma', '', 41.4, 23.1, 'H', 'STM') +
        row(3, 'Skrat', 'Skrat', '', 41.35, 23, 'P', 'PPL'),
      'names.txt':
        row(10, 1, 'bg', 'Ключ') +
        row(11, 1, '', 'Klyuch-Kyoy') +
        row(12, 1, 'link', 'https://en.wikipedia.org/wiki/Klyuch') +
        row(13, 2, '', 'Strymon'),
    });
    expect(readGeoNames(folder)).toEqual([
      {
        names: ['Klyuch', 'Kljuch', 'Ключ', 'Klyuch-Kyoy', 'https://en.wikipedia.org/wiki/Klyuch'],
        untagged: ['Klyuch-Kyoy'],
        latitude: 41.36,
        longitude: 23.02,
      },
      { names: ['Skrat', 'Skrat'], untagged: [], latitude: 41.35, longitude: 23 },
    ]);
  });
});

describe('settlementOf', () => {
  const settlement = (id: number, latitude: number, name = 'Бяла'): Settlement => ({
    ...{ id, name, nameLatin: name === 'Бяла' ? 'Byala' : 'Ruen', kind: 'village' },
    ...{ municipality: 'BGS17', latitude, longitude: 27, status: 'existing' },
  });
  const ofPlace = settlementOf([
    settlement(1, 42.5),
    settlement(2, 42.53),
    settlement(3, 43.5),
    settlement(4, 42.5, 'Руен'),
  ]);
  const place = (latitude: number, ...names: string[]) => ({
    ...{ names, untagged: [], latitude, longitude: 27 },
  });

  it('is the nearest one with the same name, in either alphabet', () => {
    expect(ofPlace(place(42.505, 'Byala'))?.id).toBe(1);
    expect(ofPlace(place(42.52, 'Anything', 'БЯЛА'))?.id).toBe(2);
    expect(ofPlace(place(42.5, 'Ruen'))?.id).toBe(4);
  });

  it('is nobody, if the name is too far or unknown', () => {
    expect(ofPlace(place(43, 'Byala'))).toBeUndefined();
    expect(ofPlace(place(42.5, 'Belaya'))).toBeUndefined();
  });
});

describe('readWikidata', () => {
  const read = (official: string, other = 'ekatte,name,language\n') =>
    readWikidata(folderWith({ 'official-names.csv': official, 'other-names.csv': other }));

  it('reads the names in our languages and the years of the official ones', () => {
    const { official, other } = read(
      [
        'ekatte,name,language,since,until',
        '04279,Горна Джумая,bg,,1950-05-09T00:00:00Z',
        '04279,Благоевград,bg,1950-05-09T00:00:00Z,',
        '04279,Blagoevgrad,en,,',
        '10447,Търново,bg,1190-01-01T00:00:00Z,http://www.wikidata.org/.well-known/genid/1',
        '',
      ].join('\r\n'),
      'ekatte,name,language\r\n68134,"Sofya, ""Sredets""",tr\r\n68134,София,ru\r\n',
    );
    expect(official).toEqual([
      { ekatte: '04279', name: 'Горна Джумая', language: 'bg', until: 1950 },
      { ekatte: '04279', name: 'Благоевград', language: 'bg', since: 1950 },
      { ekatte: '10447', name: 'Търново', language: 'bg' },
    ]);
    expect(other).toEqual([{ ekatte: '68134', name: 'Sofya, "Sredets"', language: 'tr' }]);
  });

  it('leaves out the years before there was a state to give names', () => {
    const [name] = read(
      'ekatte,name,language,since,until\n1,Бяла,bg,1877-01-01T00:00:00Z,1878-01-01T00:00:00Z',
    ).official;
    expect(name).toEqual({ ekatte: '1', name: 'Бяла', language: 'bg', until: 1878 });
  });

  it('refuses an answer to another question', () => {
    expect(() => read('name,ekatte\n')).toThrow('should have the columns ekatte,name,language');
  });
});
