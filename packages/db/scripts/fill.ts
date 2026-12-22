import pg from 'pg';
import { fill, VOLUMES } from '../tests/volumes.ts';

/** "pnpm db:fill" calls this with the address of a new and empty database on this computer. */
const admin = new pg.Client({ connectionString: process.argv[2] });
await admin.connect();
const started = Date.now();
await fill(admin);
const { rows } = await admin.query<{ size: string }>(
  'SELECT pg_size_pretty(pg_database_size(current_database())) AS size',
);
await admin.end();
for (const [table, { rows: count, why }] of Object.entries(VOLUMES)) {
  console.log(`${count.toLocaleString('en').padStart(10)}  ${table.padEnd(16)}  ${why}`);
}
console.log(`Filled with ${rows[0]?.size} in ${Math.round((Date.now() - started) / 1000)} s.`);
