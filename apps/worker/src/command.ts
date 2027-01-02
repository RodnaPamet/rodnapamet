import { forgetAgain } from '@rodnapamet/core/gone';
import type { Log } from '@rodnapamet/core/log';
import { brokenPromises } from '@rodnapamet/core/promises';
import { isAwake } from '@rodnapamet/core/scanner';
import { makeAdmin, signEverybodyOut, signMemberOut } from '@rodnapamet/core/staff';
import { askForEntries, type Database } from '@rodnapamet/db';
import { CONSUMERS, type Tools } from './consumer.ts';
import { oldAccounts } from './old-accounts.ts';
import { oldRecordings } from './old-recordings.ts';
import { bringOutSealed } from './sealed.ts';
import { startWorker } from './worker.ts';

interface Surroundings {
  readonly database: Database;
  readonly tools: Tools;
  readonly log: Log;
  /** For the answer to somebody who gave a command. */
  readonly print: (line: string) => void;
  /** Fires when the server asks the program to end. */
  readonly stop: AbortSignal;
  /** The address of the database for its owner. It is given for one command, and never to a server. */
  readonly ownerUrl?: string | undefined;
}

const USAGE = `work                            handles events until it is stopped
failures                        lists what was given up
replay <consumer> <position>    tries one of those again
admin <e-mail>                  makes a member an admin: docs/procedures/roles.md
sign-out <e-mail or telephone>  ends every session of a member: docs/procedures/sign-out.md
sign-out everybody              ends every session there is
forget-again                    after a backup: docs/procedures/restore.md
sealed <item> <folder>          for the police: docs/procedures/urgent-legal-reports.md
index-again                     writes the whole search of the archive anew: docs/adr/0065
old-accounts <file> [--write]   from the old site: docs/procedures/old-accounts.md
old-recordings <folder> [--write]  the same: docs/procedures/old-recordings.md
scanner                         tries whether the scanner finds harmful files
converters                      tries whether they work, and whether they are locked in
storage                         tries whether the storage does what we rely on: docs/settings.md`;

const SCANNER = {
  awake: 'The scanner finds the file for trying scanners, and lets a harmless one pass.',
  asleep: 'The scanner answers, but it does not tell a harmful file from a harmless one.',
  missing: 'There is no scanner, because no files can arrive here: docs/settings.md.',
};

const HEARING = {
  works: 'The one that writes down recordings has understood our voice.',
  missing: 'None of them writes down recordings: docs/settings.md.',
};

const STORAGE = {
  keeps: 'The storage does everything that we rely on.',
  missing: 'No files can arrive here, so only the storage for those that we keep was tried.',
};

const NEW_ADMIN = {
  done: 'They are an admin from now on, whenever they sign in with both steps.',
  nobody: 'No member has this e-mail address.',
  no_app: 'First they have to add an app for the second step, on their profile page.',
};

/** Runs one command. The answer is the exit code of the program. */
export async function run(
  [command = 'work', ...args]: readonly string[],
  { database, tools, log, print, stop, ownerUrl }: Surroundings,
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
  if (command === 'admin' && consumer) {
    const outcome = await makeAdmin(consumer, { database, clock: tools.clock });
    print(NEW_ADMIN[outcome]);
    return outcome === 'done' ? 0 : 1;
  }
  if (command === 'sign-out' && args.length === 1 && args[0]) {
    const isForAll = args[0] === 'everybody';
    const ended = isForAll
      ? await signEverybodyOut({ database })
      : await signMemberOut(args[0], { database });
    print(
      ended === undefined ? 'No member has this address or number.' : `Ended ${ended} sessions.`,
    );
    return ended === undefined ? 1 : 0;
  }
  if (command === 'forget-again') {
    const { items, consents, members } = await forgetAgain({ ...tools, database });
    print(
      `Removed ${items} items, ended ${consents} consents and deleted ${members} members again.`,
    );
    return 0;
  }
  if (command === 'index-again') {
    const count = await database.withSystem('Asks for the whole search', askForEntries);
    print(`Asked for ${count} items. The worker writes them one after another.`);
    return 0;
  }
  const isToWrite = args.length === 2 && args[1] === '--write';
  if (command === 'old-accounts' && args[0] && (args.length === 1 || isToWrite)) {
    return oldAccounts(args[0], isToWrite, { ...tools, database, print });
  }
  if (command === 'old-recordings' && args[0] && (args.length === 1 || isToWrite)) {
    return oldRecordings(args[0], isToWrite, { ...tools, database, print });
  }
  if (command === 'sealed' && args.length === 2) {
    const [item = '', folder = ''] = args;
    return bringOutSealed({ item, folder, ownerUrl, files: tools.files, print, stop });
  }
  if (command === 'scanner') {
    const isFine = tools.scanner && (await isAwake(tools.scanner, stop));
    if (isFine === undefined) print(SCANNER.missing);
    else print(isFine ? SCANNER.awake : SCANNER.asleep);
    return isFine ? 0 : 1;
  }
  if (command === 'converters') {
    const leaks = await tools.converters.leaks(stop);
    print('The converters work: one picture and one recording came out as they should.');
    print(tools.converters.hears ? HEARING.works : HEARING.missing);
    for (const leak of leaks) print(`They are not locked in. A hostile file could ${leak}.`);
    if (leaks.length === 0) print('They are locked in.');
    return leaks.length === 0 ? 0 : 1;
  }
  if (command === 'storage') {
    const { files, quarantine, siteUrl } = tools;
    const broken = await brokenPromises(files, quarantine, siteUrl, stop);
    if (!quarantine) print(STORAGE.missing);
    for (const sentence of broken) print(`The storage ${sentence}.`);
    if (broken.length === 0) print(STORAGE.keeps);
    return broken.length === 0 ? 0 : 1;
  }
  if (command === 'replay' && consumer && Number.isSafeInteger(Number(position))) {
    const found = await database.deliveries.replay(consumer, Number(position));
    print(found ? 'It will be tried again.' : 'There is no such failure.');
    return found ? 0 : 1;
  }
  print(USAGE);
  return 2;
}
