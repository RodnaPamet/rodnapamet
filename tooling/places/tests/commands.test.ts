import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Catalogue, PlaceName } from '@rodnapamet/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Areas from '../src/abroad/areas.ts';
import type { NamesFile } from '../src/names/file.ts';
import { writeNature } from './map/small.ts';
import { folderOf, newFolder, smallWorld } from './world.ts';

// What we chose is about towns that the small world does not have.
vi.mock('../src/names/ours.ts', () => ({ OURS: { turkish: {}, mistakes: {} } }));
// Two areas instead of all 231, so that a test can answer all questions.
vi.mock('../src/abroad/areas.ts', async (importOriginal) => {
  const { LANDS, readAreas } = await importOriginal<typeof Areas>();
  return { LANDS, AREAS: readAreas('GR makedoniya\nQ3556641 Костур\nQ210221 Лерин') };
});

let home: string;
let file: string;

beforeEach(() => {
  home = newFolder();
  mkdirSync(path.join(home, 'packages/db/data'), { recursive: true });
  file = path.join(home, 'packages/db/data/places.json');
  vi.spyOn(process, 'cwd').mockReturnValue(home);
  process.exitCode = 0;
  return () => {
    process.exitCode = 0;
  };
});

const COMMANDS = {
  cli: () => import('../src/cli.ts'),
  'app-list-cli': () => import('../src/app-list-cli.ts'),
  'names-cli': () => import('../src/names-cli.ts'),
  'abroad-cli': () => import('../src/abroad-cli.ts'),
  'map-cli': () => import('../src/map-cli.ts'),
};

async function run(command: keyof typeof COMMANDS, ...args: string[]) {
  vi.resetModules();
  const argv = process.argv;
  const log = vi.spyOn(console, 'log').mockClear().mockReturnValue();
  const error = vi.spyOn(console, 'error').mockClear().mockReturnValue();
  process.argv = ['node', command, ...args];
  try {
    await COMMANDS[command]();
  } finally {
    process.argv = argv;
  }
  const textOf = (calls: readonly unknown[][]) => calls.map(([text]) => String(text)).join('\n');
  return { code: process.exitCode, out: textOf(log.mock.calls), err: textOf(error.mock.calls) };
}

describe('the command that imports the places', () => {
  it('only shows the difference, until it is told to write', async () => {
    const folder = folderOf(smallWorld());
    const shown = await run('cli', folder);
    expect(shown.out).toContain('Settlements: 4 (4 new, 0 changed, 0 gone)');
    expect(shown.out).toContain('Nothing is written. Add --write');
    expect(existsSync(file)).toBe(false);

    expect((await run('cli', '--write', folder)).out).toContain('Written to packages/db/data/');
    const written = readFileSync(file, 'utf8');
    expect((JSON.parse(written) as Catalogue).settlements).toHaveLength(4);

    const again = await run('cli', folder, '--write');
    expect(again.out).toContain('Settlements: 4 (0 new, 0 changed, 0 gone)');
    expect(readFileSync(file, 'utf8')).toBe(written);
  });

  it('stops, if there is a list that it cannot read, for every place would get a new id', async () => {
    const folder = folderOf(smallWorld());
    writeFileSync(file, '{ "validOn": ');
    await expect(run('cli', folder, '--write')).rejects.toThrow(SyntaxError);
    expect(readFileSync(file, 'utf8')).toBe('{ "validOn": ');
  });

  it.each([[[]], [['one', 'two']]])('says how to use it, if called with %j', async (args) => {
    expect(await run('cli', ...args)).toMatchObject({
      code: 2,
      err: 'Usage: pnpm places <folder with the official files> [--write]',
    });
  });
});

describe('the command that compares the list of the old app', () => {
  it('prints what is clear and what is left', async () => {
    await run('cli', folderOf(smallWorld()), '--write');
    const list = path.join(home, 'Mesta.json');
    const entry = { Kod: '1', Name: 'Баня', Type: 'с.', Oblast: 'BGS', Obstina: 'BGS17' };
    writeFileSync(list, `\uFEFF${JSON.stringify([entry])}`);
    const { code, out } = await run('app-list-cli', list);
    expect(code).toBe(0);
    expect(out).toContain('Clear: 1\n');
    expect(out).toContain('Only in our catalogue: 3\n');
  });

  it.each([[[]], [['one', 'two']]])('says how to use it, if called with %j', async (args) => {
    const { code, err } = await run('app-list-cli', ...args);
    expect(code).toBe(2);
    expect(err).toContain('<Mesta.json of the old app>');
  });
});

describe('the command that imports the names', () => {
  /** What GeoNames and Wikidata would say about the places of the small world. */
  function namesOf({ since = '', until = '' } = {}): string {
    const folder = newFolder();
    const write = (file: string, ...lines: readonly (readonly (string | number)[])[]) => {
      mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
      const between = file.endsWith('.csv') ? ',' : '\t';
      writeFileSync(path.join(folder, file), `${lines.map((l) => l.join(between)).join('\n')}\n`);
    };
    write('geonames/places.txt', [1, 'Banya', 'Banya', '', 42.7, 27.5, 'P', 'PPL']);
    write('geonames/names.txt', [10, 1, '', 'Kuru Bana']);
    write(
      'wikidata/official-names.csv',
      ['ekatte', 'name', 'language', 'since', 'until'],
      ['00014', 'Сухата вода', 'bg', since, until],
    );
    write('wikidata/other-names.csv', ['ekatte', 'name', 'language']);
    return folder;
  }
  const readNames = () =>
    JSON.parse(
      readFileSync(path.join(home, 'packages/db/data/place-names.json'), 'utf8'),
    ) as NamesFile;

  beforeEach(async () => {
    await run('cli', folderOf(smallWorld()), '--write');
  });

  it('only shows how many are new, until it is told to write', async () => {
    const folder = namesOf({ until: '1934-08-14T00:00:00Z' });
    const shown = await run('names-cli', folder);
    expect(shown.out).toMatch(/^Names: (\d+) of 1 settlements \(\1 new or changed, 0 gone/u);
    expect(shown.out).toContain('Nothing is written. Add --write');
    expect(readNames).toThrow('ENOENT');

    const written = await run('names-cli', folder, '--write');
    expect(written.out).toContain('Written to packages/db/data/place-names.json.');
    const { sources, names } = readNames();
    expect(sources.join()).toContain('GeoNames, www.geonames.org, CC BY 4.0');
    expect(names).toContainEqual({
      ...{ settlement: 1, name: 'Сухата вода', language: 'bg', kind: 'former' },
      ...{ until: 1934, source: 'wikidata' },
    } satisfies PlaceName);

    const fewer = await run('names-cli', namesOf({ until: '1935-01-01T00:00:00Z' }));
    expect(fewer.out).toContain('(1 new or changed, 1 gone or changed)');
  });

  it('stops, if there is a list that it cannot read', async () => {
    writeFileSync(path.join(home, 'packages/db/data/place-names.json'), '{ "names": ');
    await expect(run('names-cli', namesOf(), '--write')).rejects.toThrow(SyntaxError);
  });

  it('stops, if there are no places yet', async () => {
    rmSync(file);
    await expect(run('names-cli', namesOf())).rejects.toThrow('There is no list of places yet.');
  });

  it('stops, if a name cannot be right', async () => {
    const folder = namesOf({ since: '1950-01-01T00:00:00Z', until: '1934-08-14T00:00:00Z' });
    await expect(run('names-cli', folder)).rejects.toThrow('The names are not right:\n');
  });

  it.each([[[]], [['one', 'two']]])('says how to use it, if called with %j', async (args) => {
    expect(await run('names-cli', ...args)).toMatchObject({
      code: 2,
      err: 'Usage: pnpm place-names <folder with the lists of names> [--write]',
    });
  });
});

describe('the command that imports the places abroad', () => {
  const wd = (id: string) => `http://www.wikidata.org/entity/${id}`;
  const readData = (name: string) =>
    JSON.parse(readFileSync(path.join(home, 'packages/db/data', name), 'utf8')) as unknown;

  /** A folder with the questions, and what Wikidata would say to them. */
  async function answered({ latitude = 40.56 } = {}): Promise<string> {
    const folder = newFolder();
    mkdirSync(folder, { recursive: true });
    expect((await run('abroad-cli', '--ask', folder)).out).toBe(
      `2 questions are in ${folder}. docs/places.md says how to send them.`,
    );
    const write = (name: string, ...lines: readonly (readonly string[])[]) => {
      const text = lines.map((cells) => `${cells.join(',')}\n`).join('');
      writeFileSync(path.join(folder, `${name}.csv`), text);
    };
    write(
      'places-GR-1',
      ['place', 'unit', 'title', 'kind', 'point'],
      [wd('Q1'), wd('Q3556641'), 'Загоричани', wd('Q532'), `Point(21.44 ${latitude})`],
    );
    write(
      'names-GR-1',
      ['place', 'name', 'language', 'from', 'since', 'until'],
      [wd('Q1'), 'Βασιλειάδα', 'el', 'label', '', ''],
    );
    return folder;
  }

  it('asks, shows what is new, and writes both lists', async () => {
    const folder = await answered();
    const shown = await run('abroad-cli', folder);
    expect(shown.out).toContain('Settlements: 1 (1 new, 0 changed, 0 gone)');
    expect(shown.out).toContain('Nothing is written. Add --write');
    expect(() => readData('places-abroad.json')).toThrow('ENOENT');

    expect((await run('abroad-cli', folder, '--write')).out).toContain(
      'Written to packages/db/data/places-abroad.json and packages/db/data/place-names-abroad.json.',
    );
    expect(readData('places-abroad.json')).toMatchObject({
      areas: [{ id: 'Q3556641' }],
      settlements: [{ id: 10_000, name: 'Загоричани' }],
    });
    expect(readData('place-names-abroad.json')).toMatchObject({
      sources: [
        'Wikidata, www.wikidata.org, CC0 1.0; chosen and compared by us',
        'GeoNames, www.geonames.org, CC BY 4.0; for one name',
      ],
      names: [{ settlement: 10_000, name: 'Βασιλειάδα', language: 'el', kind: 'present' }],
    });
    expect((await run('abroad-cli', folder)).out).toContain('(0 new, 0 changed, 0 gone)\nBy land');
  });

  it('stops, if a place cannot be right', async () => {
    const folder = await answered({ latitude: 60 });
    await expect(run('abroad-cli', folder, '--write')).rejects.toThrow(
      'The list is not right:\nSettlement 10000 lies too far away.',
    );
    expect(() => readData('places-abroad.json')).toThrow('ENOENT');
  });

  it.each([[[]], [['one', 'two']], [['one', '--ask', '--write']], [['one', '--all']]])(
    'says how to use it, if called with %j',
    async (args) => {
      expect(await run('abroad-cli', ...args)).toMatchObject({
        code: 2,
        err: 'Usage: pnpm places-abroad <folder with the answers of Wikidata> [--ask | --write]',
      });
    },
  );
});

describe('the command that draws the map', () => {
  const inSite = (...parts: string[]) => path.join(home, 'apps/web/public/map', ...parts);

  async function drawn(): Promise<string> {
    const folder = folderOf(smallWorld());
    writeNature(folder);
    await run('cli', folder, '--write');
    const abroad = {
      validOn: '2026-12-25',
      lands: [{ id: 'makedoniya' }],
      areas: [{ id: 'Q3556641', land: 'makedoniya' }],
      settlements: [{ id: 10_000, area: 'Q3556641', latitude: 40.6, longitude: 21.4 }],
    };
    const list = path.join(home, 'packages/db/data/places-abroad.json');
    writeFileSync(list, JSON.stringify(abroad));
    return folder;
  }

  it('says how large the files are, and writes them only if it is told to', async () => {
    const folder = await drawn();
    const shown = await run('map-cli', folder);
    expect(shown.out).toMatch(/^187 files with \d+ kB together\.\nNothing is written\./u);
    expect(existsSync(inSite())).toBe(false);

    mkdirSync(inSite('still'), { recursive: true });
    writeFileSync(inSite('still/old.svg'), 'of a region that is gone');
    expect((await run('map-cli', folder, '--write')).out).toContain(
      'Written to apps/web/public/map.',
    );
    expect(existsSync(inSite('tiles/8/147/94.pbf'))).toBe(true);
    expect(readFileSync(inSite('still/region/burgas.svg'), 'utf8')).toMatch(/^<svg /u);
    expect(existsSync(inSite('still/land/makedoniya.svg'))).toBe(true);
    expect(existsSync(inSite('still/old.svg'))).toBe(false);
  });

  it('needs the lists of places', async () => {
    await expect(run('map-cli', folderOf(smallWorld()))).rejects.toThrow('docs/places.md');
  });

  it.each([[[]], [['one', 'two']], [['one', '--all']]])(
    'says how to use it, if called with %j',
    async (args) => {
      expect(await run('map-cli', ...args)).toMatchObject({
        code: 2,
        err: 'Usage: pnpm map-files <folder with the files of the institute> [--write]',
      });
    },
  );
});
