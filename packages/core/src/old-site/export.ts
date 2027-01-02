import { createHash } from 'node:crypto';
import { z } from 'zod';

/** The file is not what we expect. It says where, but never what stands there. */
export class NotTheExport extends Error {
  override readonly name = 'NotTheExport';
}

/** What stands in a column. One program writes every value as text, and another one numbers as numbers. */
export const column = z.union([z.string(), z.number().transform(String)]).nullable();

const EXPORT = z.array(z.looseObject({ type: z.string() }));

/** Reads a table from what phpMyAdmin exports as JSON. A row that is not like the others stops everything. */
export function readTable<Row extends z.ZodType>(
  text: string,
  {
    table,
    row,
    keyOf,
  }: {
    readonly table: string;
    readonly row: Row;
    /** What no two rows have in common. */
    readonly keyOf: (row: z.output<Row>) => number | string;
  },
): readonly z.output<Row>[] {
  const tables = expect(table, EXPORT, parse(text)).filter(
    ({ type, name }) => type === 'table' && name === table,
  );
  const rows = z
    .array(row)
    .refine((found) => new Set(found.map(keyOf)).size === found.length, 'twice');
  const [{ data }] = expect(table, z.tuple([z.object({ data: rows })]), tables);
  return data;
}

/**
 * The same thing of the old site gives the same id for ever, such as "users/12". So an import can run again, whatever
 * moves later finds its owner by the number alone, and whoever has left is known without their number being written
 * down.
 */
export function oldId(what: string): string {
  const bytes = createHash('sha256').update(`www.rodnapamet.bg/${what}`).digest();
  // Version 8 is for ids that somebody makes in a way of their own: RFC 9562.
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x80, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  const digits = bytes.toString('hex', 0, 16);
  return digits.replace(/^(.{8})(.{4})(.{4})(.{4})/u, '$1-$2-$3-$4-');
}

/** MySQL writes "2021-05-04 10:11:12", and zeros if it was never told. A few hours more or less do not matter. */
export function momentOf(written: string | null): Date | null {
  const moment = new Date(`${written?.replace(' ', 'T')}Z`);
  return Number.isNaN(moment.getTime()) ? null : moment;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // The error of the parser would show a piece of the file.
    throw new NotTheExport('This is not JSON.');
  }
}

function expect<Shape extends z.ZodType>(
  table: string,
  shape: Shape,
  found: unknown,
): z.output<Shape> {
  const { success, data, error } = shape.safeParse(found);
  if (success) return data;
  // The first ones are enough, however many rows there are.
  const places = error.issues.slice(0, 5).map(({ path }) => path.join('.') || table);
  throw new NotTheExport(`This is not the export of "${table}". Look at: ${places.join(', ')}`);
}
