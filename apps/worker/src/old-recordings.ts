import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  bringOldRecordings,
  type OldRecordingsReport,
  type OldRecordingsTools,
} from '@rodnapamet/core/old-recordings';
import { tellWhatComes, type Print, type Said } from './old-site.ts';

const SAID: Said<keyof OldRecordingsReport> = {
  brought: ['become drafts that only their member sees', false],
  already: ['came with an earlier import', false],
  waiting: ['came with an earlier import, and our server still has to look at their file', false],
  refused: ['came with an earlier import, and our server refused their file', true],
  removed: ['were removed from this site, and stay away', false],
  left: ['are of people who have left this site, and stay away', true],
  noMember: ['are of an account that has not come, and stay behind', true],
  unknown: ['are of a kind that we do not know, or have a file that is no recording', true],
  tooYoung: ['are of somebody under 18, and stay behind', true],
  noFile: ['have no file in this folder', true],
  tooLarge: ['have a file that is too large for this site', true],
  changed: ['have another file than the list of checksums says', true],
  noPlace: ['of the new drafts have no place that we are sure of', true],
  noDay: ['of the new drafts have no day', true],
  noSpeaker: ['of the new drafts do not say who speaks', true],
  noText: ['of the new drafts have lost a text that we cannot show', true],
};

/**
 * Brings the recordings over that this folder holds, or only says what would happen. It prints the ids that
 * they had on the old site, and nothing else about anybody.
 */
export async function oldRecordings(
  folder: string,
  isToWrite: boolean,
  {
    print,
    quarantine,
    ...tools
  }: Omit<OldRecordingsTools, 'quarantine'> & {
    readonly quarantine: OldRecordingsTools['quarantine'] | undefined;
    readonly print: Print;
  },
): Promise<number> {
  if (!quarantine) {
    print('No files can arrive here: docs/settings.md.');
    return 1;
  }
  const read = (name: string) => readFile(path.join(folder, name), 'utf8').catch(() => null);
  const [videos, checksums] = [await read('videos.json'), await read('checksums.txt')];
  if (videos === null || checksums === null) {
    print('This folder needs videos.json and checksums.txt: docs/procedures/old-recordings.md.');
    return 1;
  }
  const code = await tellWhatComes(
    () =>
      bringOldRecordings({ videos, checksums, folder }, { isToWrite }, { ...tools, quarantine }),
    SAID,
    { isToWrite, perLine: 1, print },
  );
  if (code === 0)
    print('Nobody has shown us that those who speak have agreed. So every one of them is private.');
  return code;
}
