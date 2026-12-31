import { createReadStream } from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { emit, type Database } from '@rodnapamet/db';
import { HEAD_SIZE, lookInside, type FileFault, type FileType } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Converted, Converters } from '../converters/index.ts';
import type { FileStore } from '../files.ts';
import { inFolder } from '../folder.ts';
import type { Quarantine } from '../quarantine.ts';
import type { Scanner } from '../scanner.ts';
import { keepCopies, removeCopies } from './copies.ts';
import { keyOf } from './files.ts';
import { fingerprintOf } from './fingerprint.ts';

export interface CheckTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
  readonly quarantine: Quarantine;
  readonly scanner: Scanner;
  readonly converters: Converters;
  readonly files: FileStore;
  readonly signal: AbortSignal;
}

/**
 * Looks at what has arrived: whether it is what the member has chosen, down to the last byte, whether it is of the
 * kind that it says it is, and whether it would do harm. Then it makes the copies that the pages show. All of that
 * takes a while, so no transaction is open meanwhile. Whoever asks a second time changes nothing.
 */
export async function checkFile(id: string, tools: CheckTools): Promise<void> {
  const { database, clock, quarantine, files } = tools;
  const file = await database.withSystem('Reads what a file should be', (tx) =>
    tx.archiveFile.findUnique({
      where: { id },
      select: { state: true, itemId: true, type: true, size: true, fingerprint: true },
    }),
  );
  // Somebody has taken it out, perhaps while we made its copies.
  if (!file) return removeCopies(id, files);
  if (file.state !== 'arrived') return;

  const found = await inFolder(async (folder) => {
    const outcome = await lookAt(id, { ...file, type: file.type as FileType, folder }, tools);
    if ('fault' in outcome) return outcome;
    await keepCopies(id, outcome.copies, files);
    return { type: outcome.type, ...outcome.measures };
  });
  const isRefused = 'fault' in found;
  const isWritten = await database.withSystem('Writes down what a file is', async (tx) => {
    const { count } = await tx.archiveFile.updateMany({
      where: { id, state: 'arrived' },
      data: { ...found, state: isRefused ? 'refused' : 'ready', checkedAt: clock.now() },
    });
    if (count === 1) await emit(tx, { name: 'archive_item.file_checked', about: file.itemId });
    return count === 1;
  });
  if (!isWritten) return checkFile(id, tools);
  // If we are stopped before this line, whoever tidies the storage takes it away.
  if (isRefused) await quarantine.remove(keyOf(id));
}

/** What the member has told us about a file, and where we may put it down. */
interface Announced {
  readonly type: FileType;
  readonly size: number;
  readonly fingerprint: Uint8Array;
  readonly folder: string;
}

/** Its real type and its copies, or the first thing that is wrong with it. */
async function lookAt(
  id: string,
  { type, size, fingerprint, folder }: Announced,
  { quarantine, scanner, converters, signal }: CheckTools,
): Promise<{ readonly fault: FileFault } | (Whole & { readonly type: FileType })> {
  const content = await quarantine.read(keyOf(id));
  const place = path.join(folder, 'original');
  const file = await open(place, 'wx+');
  try {
    const found = content && (await fingerprintOf(putDown(file, until(signal, content))));
    const isTheSame = found?.size === size && Buffer.compare(found.fingerprint, fingerprint) === 0;
    if (!isTheSame) return { fault: 'incomplete' };

    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_SIZE), 0, HEAD_SIZE, 0);
    const inside = lookInside(type, buffer.subarray(0, bytesRead));
    if ('fault' in inside) return inside;

    if (await scanner.isHarmful(createReadStream(place), signal)) return { fault: 'harmful' };
    const made = await converters.convert({ path: place, type: inside.type, folder, signal });
    return 'fault' in made ? made : { ...made, type: inside.type };
  } finally {
    await file.close();
  }
}

type Whole = Exclude<Converted, { readonly fault: unknown }>;

/** Hands on what it reads, after it has written it down. */
async function* putDown(file: FileHandle, content: AsyncIterable<Uint8Array>) {
  for await (const piece of content) {
    await file.appendFile(piece);
    yield piece;
  }
}

/** Stops in the middle if somebody else has this task by now, or if we have to end. */
async function* until(signal: AbortSignal, content: AsyncIterable<Uint8Array>) {
  for await (const piece of content) {
    signal.throwIfAborted();
    yield piece;
  }
}
