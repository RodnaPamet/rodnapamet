import type { SystemTransaction } from './database.ts';
import { Prisma, type PrismaClient } from './generated/client.ts';
import type { HeldMember } from './members.ts';
import { DATA_HANDLING, type CopiedAs } from './personal-data.ts';

export interface CopiedField {
  readonly table: string;
  readonly column: string;
  readonly as: CopiedAs;
  /** Moments and days are written as in ISO 8601. */
  readonly value: string | number | boolean;
}

export interface CopiedTable {
  readonly table: string;
  /** The latest first. What we do not know is left out. */
  readonly rows: readonly (readonly CopiedField[])[];
  /** Whether there are more rows than these. */
  readonly more: boolean;
}

/** More rows of one kind than this nobody reads. */
const MOST = 1000;

interface Column {
  readonly table: string;
  readonly column: string;
  readonly as: CopiedAs;
}
const COPIED = Object.entries(DATA_HANDLING).flatMap(([table, handling]) => {
  if (!handling.personal || handling.exported === false) return [];
  const columns = Object.entries(handling.exported.columns);
  const { member, exported } = handling;
  return [
    {
      table,
      member,
      isForHeirs: exported.withheldFromHeirs === false,
      columns: columns.map(([column, as]) => ({ table, column, as })),
    },
  ];
});
/** What was written down for a consent is shown together with it. */
const OF_CONSENTS = COPIED.filter(({ member }) => member === 'consent_id');

/**
 * Everything that we keep about a held member and that tells them something, or what of it their heirs may
 * have: DATA_HANDLING says what.
 */
export async function copyOf(
  tx: SystemTransaction,
  member: HeldMember,
  reader: 'member' | 'heirs',
): Promise<CopiedTable[]> {
  const isShown = ({ isForHeirs }: { isForHeirs: boolean }) => reader === 'member' || isForHeirs;
  const copy: CopiedTable[] = [];
  for (const { table, member: owner, columns } of COPIED.filter(isShown)) {
    if (owner === 'consent_id') continue;
    const joined = table === 'consent' ? OF_CONSENTS.filter(isShown) : [];
    const all = [...columns, ...joined.flatMap((other) => other.columns)];
    const rows = await read(tx, {
      table,
      joined,
      columns: all,
      whose: whose(table, owner, member),
    });
    copy.push({ table, rows: rows.slice(0, MOST), more: rows.length > MOST });
  }
  return copy;
}

async function read(
  tx: SystemTransaction,
  from: {
    readonly table: string;
    readonly joined: readonly { readonly table: string }[];
    readonly columns: readonly Column[];
    readonly whose: Prisma.Sql;
  },
): Promise<CopiedField[][]> {
  const table = name(from.table);
  const joins = from.joined.map(
    (other) =>
      Prisma.sql`LEFT JOIN ${name(other.table)} ON ${name(other.table)}.consent_id = ${table}.id`,
  );
  const pairs = from.columns.map(
    ({ table: of, column }, place) =>
      Prisma.sql`${name(of)}.${name(column)} AS ${name(String(place))}`,
  );
  const latest = from.columns.find(({ as }) => as === 'moment');
  const order = latest ? Prisma.sql`ORDER BY ${table}.${name(latest.column)} DESC` : Prisma.empty;
  const raw = tx as unknown as Pick<PrismaClient, '$queryRaw'>;
  // As JSON, so that a day stays a day and does not become the midnight before it.
  const rows = await raw.$queryRaw<{ readonly row: Readonly<Record<string, Kept>> }[]>`
    SELECT to_jsonb(part) AS row FROM (
      SELECT ${Prisma.join(pairs)} FROM ${Prisma.join([table, ...joins], ' ')}
      WHERE ${from.whose} ${order} LIMIT ${MOST + 1}
    ) part`;
  return rows.map(({ row }) =>
    from.columns.flatMap((column, place) => {
      const value = row[place] ?? null;
      if (value === null || (Array.isArray(value) && column.as === 'words' && !value.length))
        return [];
      return [{ ...column, value: typeof value === 'object' ? JSON.stringify(value) : value }];
    }),
  );
}
/** What somebody suggested for a page is kept as an object, and several words as a list. */
type Kept = CopiedField['value'] | object | null;

/**
 * With the consents also those that the member gave with this address before they had an account,
 * because we had asked then whether it is theirs. We do not ask that about a message from the contact
 * page, so one that somebody sent without signing in can come from another person who mistook the address.
 * With what is written down also what our team did with the account, because they may know when and why.
 */
function whose(table: string, owner: string, { id, email }: HeldMember): Prisma.Sql {
  const own = Prisma.sql`${name(table)}.${name(owner)} = ${id}::uuid`;
  switch (table) {
    case 'consent':
      return Prisma.sql`(${own} OR news_reader.email = ${email})`;
    case 'audit_log':
      return Prisma.sql`(${own} OR (subject_type = 'member' AND subject_id = ${id}::uuid))`;
    default:
      return own;
  }
}

/** A table or a column, by a name that stands in our own code. */
const name = (text: string): Prisma.Sql => Prisma.raw(`"${text}"`);
