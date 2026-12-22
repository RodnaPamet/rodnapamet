import { openDatabase } from '@rodnapamet/db';
import { run } from './command.ts';

/** Step 1.8 reads all settings in one place when the program starts. Until then: here. */
function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The setting ${name} is missing.`);
  return value;
}

const stop = new AbortController();
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    stop.abort();
  });
}
const database = openDatabase({
  appUrl: setting('APP_DATABASE_URL'),
  systemUrl: setting('SYSTEM_DATABASE_URL'),
});
const print = (line: string) => process.stdout.write(`${line}\n`);
process.exitCode = await run(process.argv.slice(2), { database, print, stop: stop.signal });
await database.close();
