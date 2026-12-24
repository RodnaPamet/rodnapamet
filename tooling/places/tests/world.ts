import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { onTestFinished } from 'vitest';
import { toMetres } from '../src/borders.ts';

/** A small country in the form of the official files, of which a test changes what it needs. */
export interface World {
  regions: { Identifier: string; Name: string; NameLatin: string; UnitLevel: string }[];
  municipalities: { Identifier: string; Name: string; NameLatin: string; Shape: Uint8Array }[];
  settlements: {
    Identifier: string;
    Name: string;
    NameLatin: string;
    Type: string;
    MunCode: string;
    RederencePeriodBegin: string;
    xcoord: number;
    ycoord: number;
  }[];
  register: Readonly<Record<'ek_obl' | 'ek_obst' | 'ek_atte', Record<string, string>[]>>;
}

type Corner = readonly [longitude: number, latitude: number];

/** All points between two corners, as the rings of a square. */
export const square = ([west, south]: Corner, [east, north]: Corner): Corner[] => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];

interface Written {
  readonly isLittle?: boolean;
  /** The kind of box that the file keeps around the shape. */
  readonly box?: number;
  readonly kind?: number;
}

const BOX_BYTES = [0, 32, 48, 48, 64];

/** An area of several parts, each with its outer ring first, as GeoPackage writes it. */
export function areaOf(
  parts: readonly (readonly (readonly Corner[])[])[],
  { isLittle = true, box = 1, kind = 6 }: Written = {},
): Uint8Array {
  const bytes: number[] = [];
  const add = (size: 1 | 4 | 8, value: number) => {
    const view = new DataView(new ArrayBuffer(size));
    if (size === 1) view.setUint8(0, value);
    else if (size === 4) view.setUint32(0, value, isLittle);
    else view.setFloat64(0, value, isLittle);
    bytes.push(...new Uint8Array(view.buffer));
  };
  const begin = (shape: number, count: number) => {
    add(1, isLittle ? 1 : 0);
    add(4, shape);
    add(4, count);
  };
  bytes.push(0x47, 0x50, 0, (box << 1) | (isLittle ? 1 : 0));
  add(4, 9391);
  bytes.push(...Array.from({ length: BOX_BYTES[box] ?? 0 }, () => 7));
  begin(kind, parts.length);
  for (const rings of parts) {
    begin(3, rings.length);
    for (const ring of rings) {
      add(4, ring.length);
      for (const [longitude, latitude] of ring) {
        for (const metres of toMetres({ latitude, longitude })) add(8, metres);
      }
    }
  }
  return Uint8Array.from(bytes);
}

const place = (Identifier: string, Name: string, NameLatin: string, Type: string, at: Corner) => ({
  Identifier,
  Name,
  NameLatin,
  Type,
  MunCode: 'BGS17',
  RederencePeriodBegin: '2025-12-31',
  xcoord: at[0],
  ycoord: at[1],
});

export const smallWorld = (): World => ({
  regions: [
    { Identifier: 'BG3', Name: 'Северна', NameLatin: 'North', UnitLevel: 'NUTS1' },
    { Identifier: 'BGS', Name: 'Бургас', NameLatin: 'Burgas', UnitLevel: 'NUTS3' },
  ],
  municipalities: [
    {
      Identifier: 'BGS17',
      Name: 'Поморие',
      NameLatin: 'Pomorie',
      Shape: areaOf([[square([27.4, 42.5], [27.7, 42.8])]]),
    },
  ],
  settlements: [
    place('57491', 'Поморие', 'Pomorie', 'гр.', [27.6400001, 42.5600009]),
    place('00014', 'Баня (Гара Баня)', 'Banya', 'с.', [27.5, 42.7]),
    place('00031', 'Свети Георги', 'Sveti Georgi', 'ман.', [27.62, 42.57]),
  ],
  register: {
    ek_obl: [{ oblast: 'BGS' }, { Дата: '15/05/2026' }],
    ek_obst: [{ obshtina: 'BGS17' }],
    ek_atte: [
      { ekatte: '57491', t_v_m: 'гр.', name: 'Поморие', obshtina: 'BGS17' },
      { ekatte: '00014', t_v_m: 'с.', name: 'Баня', obshtina: 'BGS17' },
      { ekatte: '00031', t_v_m: 'ман.', name: 'Свети Георги', obshtina: 'BGS17' },
    ],
  },
});

/** Changes something of the settlement with this code. */
export function alter(
  world: World,
  code: string,
  change: Partial<World['settlements'][number]>,
): void {
  world.settlements = world.settlements.map((settlement) =>
    settlement.Identifier === code ? { ...settlement, ...change } : settlement,
  );
}

/** An empty folder that goes when the test is over. */
export function newFolder(): string {
  const folder = mkdtempSync(path.join(tmpdir(), 'places-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true });
  });
  return folder;
}

/** Writes the world as official files into a folder of its own. */
export function folderOf(world: World): string {
  const folder = path.join(newFolder(), 'in');
  mkdirSync(folder);
  writeMap(path.join(folder, 'SU_BG_NSI_NM_2025_1.gpkg'), world.settlements);
  writeMap(path.join(folder, 'SU_BG_NSI_LAU_2024_1.gpkg'), world.municipalities);
  writeMap(path.join(folder, 'SU_BG_NSI_NUTS_2024_1.gpkg'), [
    // The real file has shapes here as well, which nobody reads.
    ...world.regions,
  ]);
  for (const [name, rows] of Object.entries(world.register)) {
    writeFileSync(path.join(folder, `${name}.json`), `\uFEFF${JSON.stringify(rows)}`);
  }
  return folder;
}

export function writeMap(
  file: string,
  rows: readonly object[],
  tables: readonly string[] = ['places'],
): void {
  const database = new DatabaseSync(file);
  database.exec('CREATE TABLE gpkg_contents (table_name TEXT)');
  for (const table of tables) {
    database.prepare('INSERT INTO gpkg_contents VALUES (?)').run(table);
  }
  const columns = Object.keys(rows[0] ?? { Identifier: '' });
  database.exec(`CREATE TABLE places (${columns.map((name) => `"${name}"`).join(', ')})`);
  const insert = database.prepare(
    `INSERT INTO places VALUES (${columns.map(() => '?').join(', ')})`,
  );
  for (const row of rows) insert.run(...(Object.values(row) as (string | number | Uint8Array)[]));
  database.close();
}
