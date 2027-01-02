import { readFile } from 'node:fs/promises';
import {
  bringOldAccounts,
  type OldAccountsReport,
  type OldAccountsTools,
} from '@rodnapamet/core/old-accounts';
import { tellWhatComes, type Print, type Said } from './old-site.ts';

const SAID: Said<keyof OldAccountsReport> = {
  brought: ['become members', false],
  sameAddress: ['have the address of another old account, and are joined to that one', true],
  joined: ['have the address of a member of this site, and are joined to them', true],
  already: ['came with an earlier import', false],
  left: ['are of people who have left this site, and stay away', true],
  reserved: ['have an address that may still go back to another member: try again in a week', true],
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
  { print, ...tools }: OldAccountsTools & { readonly print: Print },
): Promise<number> {
  const text = await readFile(file, 'utf8').catch(() => null);
  if (text === null) {
    print('This file cannot be read.');
    return 1;
  }
  return tellWhatComes(() => bringOldAccounts(text, { isToWrite }, tools), SAID, {
    ...{ isToWrite, perLine: 20, print },
  });
}
