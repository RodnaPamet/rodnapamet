import { readFile } from 'node:fs/promises';
import {
  bringOldAccounts,
  NotTheExport,
  type OldAccountsReport,
  type OldAccountsTools,
} from '@rodnapamet/core/old-accounts';

/** What the report says about each outcome, and whether somebody may want to look at these accounts. */
const SAID: Readonly<Record<keyof OldAccountsReport, readonly [text: string, isToList: boolean]>> =
  {
    brought: ['become members', false],
    sameAddress: ['have the address of another old account, and are joined to that one', true],
    joined: ['have the address of a member of this site, and are joined to them', true],
    already: ['came with an earlier import', false],
    left: ['are of people who have left this site, and stay away', true],
    reserved: [
      'have an address that may still go back to another member: try again in a week',
      true,
    ],
    unconfirmed: ['were never confirmed, and stay behind', false],
    noAddress: ['have no address that works, and stay behind', true],
    noPassword: ['of the new members have no password that we can check, and need a new one', true],
    noName: ['of the new members have no name that we can show', true],
  };

/**
 * Brings the accounts over that this file holds, or only says what would happen. It prints the numbers that
 * the accounts had on the old site, and nothing else about anybody.
 */
export async function oldAccounts(
  file: string,
  isToWrite: boolean,
  { print, ...tools }: OldAccountsTools & { readonly print: (line: string) => void },
): Promise<number> {
  const text = await readFile(file, 'utf8').catch(() => null);
  if (text === null) {
    print('This file cannot be read.');
    return 1;
  }
  try {
    const report = await bringOldAccounts(text, { isToWrite }, tools);
    for (const [outcome, [said, isToList]] of Object.entries(SAID)) {
      const numbers = report[outcome as keyof OldAccountsReport];
      print(`${String(numbers.length).padStart(6)} ${said}`);
      if (isToList && numbers.length > 0) print(`       ${numbers.join(' ')}`);
    }
    print(isToWrite ? 'Done.' : 'Nothing was written. Add --write to do it.');
    return 0;
  } catch (error) {
    if (!(error instanceof NotTheExport)) throw error;
    print(error.message);
    return 1;
  }
}
