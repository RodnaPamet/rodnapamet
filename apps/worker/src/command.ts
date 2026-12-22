import type { Log } from '@rodnapamet/core/log';
import type { Database } from '@rodnapamet/db';
import { CONSUMERS, type Tools } from './consumer.ts';
import { startWorker } from './worker.ts';

interface Surroundings {
  readonly database: Database;
  readonly tools: Tools;
  readonly log: Log;
  /** For the answer to somebody who gave a command. */
  readonly print: (line: string) => void;
  /** Fires when the server asks the program to end. */
  readonly stop: AbortSignal;
}

const USAGE = `work                            handles events until it is stopped
failures                        lists what was given up
replay <consumer> <position>    tries one of those again`;

/** Runs one command. The answer is the exit code of the program. */
export async function run(
  [command = 'work', ...args]: readonly string[],
  { database, tools, log, print, stop }: Surroundings,
): Promise<number> {
  if (command === 'work') {
    const worker = startWorker({ database, tools, consumers: CONSUMERS, log });
    if (!stop.aborted) {
      await new Promise((resolve) => {
        stop.addEventListener('abort', resolve, { once: true });
      });
    }
    await worker.stop();
    return 0;
  }
  if (command === 'failures') {
    const failures = await database.deliveries.failures();
    for (const { failedAt, broken, ...failure } of failures) {
      const { consumer, position, name, about, attempts } = failure;
      print(`${consumer} ${position}  ${name} ${about}, ${attempts} attempts`);
      print(`    ${failedAt.toISOString()} ${broken.name} ${broken.at[0] ?? ''}`);
    }
    if (failures.length === 0) print('Nothing was given up.');
    return 0;
  }
  const [consumer, position] = args;
  if (command === 'replay' && consumer && Number.isSafeInteger(Number(position))) {
    const found = await database.deliveries.replay(consumer, Number(position));
    print(found ? 'It will be tried again.' : 'There is no such failure.');
    return found ? 0 : 1;
  }
  print(USAGE);
  return 2;
}
