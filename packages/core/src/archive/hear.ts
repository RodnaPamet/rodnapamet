import path from 'node:path';
import { Refusal } from '@rodnapamet/contracts';
import { emit, type Database, type ViewerTransaction } from '@rodnapamet/db';
import { partToHear, writeHeard, type Member } from '@rodnapamet/domain';
import type { Converters } from '../converters/index.ts';
import type { FileStore } from '../files.ts';
import { inFolder } from '../folder.ts';
import { keptKey } from './kept.ts';
import { holdDraft } from './move.ts';
import type { ArchiveTools } from './own.ts';
import type { FileOfItem } from './speech.ts';

/** A recording to which a program can listen, and how far it has got with it. */
interface Listening {
  readonly id: string;
  readonly seconds: number;
  readonly transcript: string | null;
  readonly heardUntil: number | null;
}

/** Asks a program to write down what is said in a recording of a draft. It writes over nothing that is there. */
export const askToHear = (
  member: Member,
  of: FileOfItem,
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const { id, seconds, transcript, heardUntil } = await draftOf(tx, of, clock.now());
    if (heardUntil !== null && heardUntil < seconds) return;
    if (transcript !== null) throw new Refusal('conflict');
    await tx.archiveFile.updateMany({ where: { id }, data: { heardUntil: 0 } });
    await emit(tx, { name: 'archive_file.to_hear', about: id });
  });

/** Tells the program to stop. What it has written down until then stays. */
export const stopHearing = (
  member: Member,
  of: FileOfItem,
  { database, clock }: ArchiveTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    await endHearing(tx, await draftOf(tx, of, clock.now()));
  });

async function draftOf(
  tx: ViewerTransaction,
  { item: itemId, file: id }: FileOfItem,
  now: Date,
): Promise<Listening> {
  await holdDraft(tx, { id: itemId, kind: { in: ['audio'] } }, now);
  const file = await tx.archiveFile.findFirst({
    where: { id, itemId },
    select: { seconds: true, transcript: true, heardUntil: true },
  });
  if (!file) throw new Refusal('not_found');
  const { seconds, ...rest } = file;
  // Until somebody has looked at the file we do not know whether there is anything to hear in it.
  if (seconds === null) throw new Refusal('conflict');
  return { id, seconds, ...rest };
}

/**
 * After this the program writes down nothing more of this recording. It can do that until the very last moment, so the
 * rows say whether there is something of it, and not what we have read before.
 */
export async function endHearing(
  tx: Pick<ViewerTransaction, 'archiveFile'>,
  { id, seconds }: { readonly id: string; readonly seconds: number | null },
): Promise<void> {
  const going = { id, heardUntil: { lt: seconds ?? 0 } };
  await tx.archiveFile.updateMany({
    where: { ...going, transcript: null },
    data: { heardUntil: null },
  });
  await tx.archiveFile.updateMany({ where: going, data: { heardUntil: seconds } });
}

export interface HearTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly converters: Pick<Converters, 'hear'>;
  readonly files: Pick<FileStore, 'save'>;
  readonly signal: AbortSignal;
}

/**
 * Writes down what is said in a recording, ten minutes at a time, as long as its contributor wants that. It listens to
 * the copy that others will get, so what has once been muted does not come into the text. Whoever goes on after an
 * interruption begins where the text ends.
 */
export async function hearFile(id: string, tools: HearTools): Promise<void> {
  const { database, converters, files, signal } = tools;
  const file = await database.withSystem('Reads how far a program has listened', (tx) =>
    tx.archiveFile.findUnique({
      where: { id },
      select: { seconds: true, silenced: true, transcript: true, heardUntil: true },
    }),
  );
  // Somebody has removed the recording, has told the program to stop, or has written something else.
  if (!file || file.seconds === null || file.heardUntil === null) return;
  const { seconds } = file;
  const first = partToHear(file.heardUntil, seconds);
  if (!first) return;
  await inFolder(async (folder) => {
    const place = path.join(folder, 'sound.mp4');
    if (!(await files.save(keptKey(id, 'sound', { without: file.silenced }), place, signal)))
      throw new Error(`The sound of ${id} is not in the storage.`);
    let text = file.transcript ?? '';
    for (let part: typeof first | undefined = first; part;) {
      const { from } = part;
      const heard = await converters.hear({ path: place, folder, signal, part });
      // If that is too much for one recording, people go on from here.
      const next = writeHeard(text, heard, part, seconds) ?? { text, until: seconds };
      const isWanted = await database.withSystem('Writes down what is said', async (tx) => {
        const { count } = await tx.archiveFile.updateMany({
          where: { id, heardUntil: from },
          data: { transcript: next.text || null, heardUntil: next.until },
        });
        return count === 1;
      });
      if (!isWanted) return;
      text = next.text;
      part = partToHear(next.until, seconds);
    }
  });
}
