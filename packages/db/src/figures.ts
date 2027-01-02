import type { Figure } from '@rodnapamet/domain';
import type { RawSql } from './corrections.ts';
import type { SystemTransaction } from './database.ts';

/** Adds one to each of these figures of a year. They are in one order, so that two of these never wait for each other. */
export async function countFigures(
  tx: SystemTransaction,
  year: number,
  names: readonly Figure[],
): Promise<void> {
  const sql = tx as unknown as RawSql;
  await sql.$executeRaw`
    INSERT INTO yearly_figure (year, name, count)
    SELECT ${year}::smallint, name, 1 FROM unnest(${[...names]}::text[]) AS name ORDER BY name
    ON CONFLICT (year, name) DO UPDATE SET count = yearly_figure.count + 1`;
}
