import type { RawSql } from './corrections.ts';
import type { SystemTransaction } from './database.ts';

/** Until the end of the transaction nobody else changes what is written on the pages of this file. */
export async function lockTexts(tx: SystemTransaction, file: string): Promise<void> {
  await (tx as unknown as RawSql).$executeRaw`
    SELECT FROM archive_file WHERE id = ${file}::uuid FOR UPDATE`;
}
