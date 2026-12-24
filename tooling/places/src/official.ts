import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Municipality, Region, Settlement, SettlementKind } from '@rodnapamet/domain';
import { ringsOf, type Rings } from './borders.ts';

/** A settlement as the state describes it, so without anything of ours. */
export type OfficialSettlement = Omit<Settlement, 'id' | 'status' | 'mergedInto' | 'ekatte'> & {
  readonly ekatte: string;
};

/** A row of the register, which has no coordinates. It is only there to compare with. */
export interface Registered {
  readonly ekatte: string;
  readonly name: string;
  readonly kind: SettlementKind;
  readonly municipality: string;
}

/** What the files of the National Statistical Institute say. docs/places.md tells where they are. */
export interface Official {
  readonly validOn: string;
  readonly regions: readonly Omit<Region, 'slug'>[];
  readonly municipalities: readonly (Municipality & { readonly borders: Rings })[];
  readonly settlements: readonly OfficialSettlement[];
  readonly register: {
    readonly regions: readonly string[];
    readonly municipalities: readonly string[];
    readonly settlements: readonly Registered[];
  };
}

/** The register writes the kind of a settlement in short. */
const KINDS: Readonly<Record<string, SettlementKind>> = {
  'гр.': 'town',
  'с.': 'village',
  'ман.': 'monastery',
};

export function kindOf(short: string): SettlementKind {
  const kind = KINDS[short];
  if (kind === undefined) throw new Error(`"${short}" is not a kind of settlement known here.`);
  return kind;
}

/** Five digits after the point are about one metre. The files have fifteen. */
const rounded = (degrees: number) => Number(degrees.toFixed(5));

export function readOfficial(folder: string): Official {
  const files = readdirSync(folder);
  const fileLike = (pattern: RegExp) => {
    const [file, ...others] = files.filter((name) => pattern.test(name));
    if (file === undefined || others.length > 0) {
      throw new Error(`${folder} should have one file like ${pattern.source}.`);
    }
    return path.join(folder, file);
  };
  const points = fileLike(/^SU_BG_NSI_NM_.+\.gpkg$/u);
  const municipalities = fileLike(/^SU_BG_NSI_LAU_.+\.gpkg$/u);
  const regions = fileLike(/^SU_BG_NSI_NUTS_.+\.gpkg$/u);
  const registered = <Key extends string>(name: string, ...keys: Key[]) =>
    readRegister(fileLike(new RegExp(`^${name}\\.json$`, 'u')), keys);

  const settlements = rowsOf<PointRow>(points);
  const days = new Set(settlements.map(({ RederencePeriodBegin }) => RederencePeriodBegin));
  const [validOn] = days;
  if (validOn === undefined || days.size > 1) throw new Error('The points are not of one day.');
  return {
    validOn,
    regions: rowsOf<AreaRow>(regions)
      .filter(({ UnitLevel }) => UnitLevel === 'NUTS3')
      .map((row) => ({ code: row.Identifier, name: row.Name, nameLatin: row.NameLatin })),
    municipalities: rowsOf<AreaRow>(municipalities).map((row) => ({
      code: row.Identifier,
      name: row.Name,
      nameLatin: row.NameLatin,
      borders: ringsOf(row.Shape),
    })),
    settlements: settlements.map((row) => ({
      ekatte: row.Identifier,
      name: row.Name,
      nameLatin: row.NameLatin,
      kind: kindOf(row.Type),
      municipality: row.MunCode,
      latitude: rounded(row.ycoord),
      longitude: rounded(row.xcoord),
    })),
    register: {
      regions: registered('ek_obl', 'oblast').map(({ oblast }) => oblast),
      municipalities: registered('ek_obst', 'obshtina').map(({ obshtina }) => obshtina),
      settlements: registered('ek_atte', 'ekatte', 'name', 't_v_m', 'obshtina').map(
        ({ ekatte, name, t_v_m: kind, obshtina }) => {
          return { ekatte, name, kind: kindOf(kind), municipality: obshtina };
        },
      ),
    },
  };
}

interface NamedRow {
  readonly Identifier: string;
  readonly Name: string;
  readonly NameLatin: string;
}

interface AreaRow extends NamedRow {
  readonly UnitLevel: string;
  readonly Shape: Uint8Array;
}

interface PointRow extends NamedRow {
  readonly Type: string;
  readonly MunCode: string;
  /** Spelled like this in the files. */
  readonly RederencePeriodBegin: string;
  readonly xcoord: number;
  readonly ycoord: number;
}

/** All rows of the only table with a map in a GeoPackage, which is a SQLite database. */
function rowsOf<Row>(file: string): Row[] {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const tables = database.prepare('SELECT table_name AS name FROM gpkg_contents').all();
    const [table] = tables;
    if (table === undefined || tables.length > 1) throw new Error(`${file} should have one table.`);
    return database
      .prepare(`SELECT * FROM "${String(table['name'])}" ORDER BY "Identifier"`)
      .all() as unknown as Row[];
  } finally {
    database.close();
  }
}

/** The rows of a file of the register that have all of this. The last one only says when it was made. */
function readRegister<Key extends string>(
  file: string,
  keys: readonly Key[],
): Record<Key, string>[] {
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/u, '');
  return (JSON.parse(text) as Partial<Record<Key, string>>[]).filter(
    (row): row is Record<Key, string> => keys.every((key) => key in row),
  );
}
