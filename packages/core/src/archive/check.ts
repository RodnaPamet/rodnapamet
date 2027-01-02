import { createHash, type Hash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { emit, type Database } from '@rodnapamet/db';
import {
  fileKindOf,
  HEAD_SIZE,
  lookInside,
  type FileFault,
  type KeptType,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Converters, Copy, Measures } from '../converters/index.ts';
import type { FileStore } from '../files.ts';
import { inFolder } from '../folder.ts';
import type { Quarantine } from '../quarantine.ts';
import type { Scanner } from '../scanner.ts';
import { keyOf } from './files.ts';
import { fingerprintOf } from './fingerprint.ts';
import { keep, removeGone, removeKept, type Kept } from './kept.ts';
import { drawPages, type BookMeasures } from './pages.ts';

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
 * kind that it says it is, and whether it would do harm. Then it makes the copies that the pages show, and brings
 * them and the original to where they stay. All of that takes a while, so no transaction is open meanwhile. Whoever
 * asks a second time changes nothing.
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
  if (!file) return removeGone(id, tools);
  if (file.state !== 'arrived') return;

  const found = await inFolder(async (folder) => {
    const announced = { ...file, type: file.type as KeptType, folder };
    const outcome = await lookAt(id, announced, tools);
    if ('fault' in outcome) return outcome;
    const { original, copies, measures, checksum } = outcome;
    await keep(id, [original, ...copies], files);
    return { type: original.type, checksum, ...measures };
  });
  const isWritten = await database.withSystem('Writes down what a file is', async (tx) => {
    const { count } = await tx.archiveFile.updateMany({
      where: { id, state: 'arrived' },
      data: { ...found, state: 'fault' in found ? 'refused' : 'ready', checkedAt: clock.now() },
    });
    if (count === 1) await emit(tx, { name: 'archive_item.file_checked', about: file.itemId });
    return count === 1;
  });
  if (!isWritten) return checkFile(id, tools);
  // The first pages of a book may lie there. If we do not come to this, they go together with its row.
  if ('fault' in found) await removeKept(id, files);
  // If we are stopped before this line, whoever tidies the storage takes it away.
  await quarantine.remove(keyOf(id));
}

/** What the member has told us about a file, and where we may put it down. */
interface Announced {
  readonly type: KeptType;
  readonly size: number;
  readonly fingerprint: Uint8Array;
  readonly folder: string;
}

/** What there is to keep of it, or the first thing that is wrong with it. */
async function lookAt(
  id: string,
  { type, size, fingerprint, folder }: Announced,
  tools: CheckTools,
): Promise<{ readonly fault: FileFault } | Whole> {
  const { quarantine, scanner, converters, signal } = tools;
  const content = await quarantine.read(keyOf(id));
  const place = path.join(folder, 'original');
  const made = path.join(folder, 'made');
  await mkdir(made);
  const file = await open(place, 'wx+');
  const sum = createHash('sha256');
  try {
    const found = content && (await fingerprintOf(putDown({ file, sum }, until(signal, content))));
    const isTheSame = found?.size === size && Buffer.compare(found.fingerprint, fingerprint) === 0;
    if (!isTheSame) return { fault: 'incomplete' };

    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_SIZE), 0, HEAD_SIZE, 0);
    const inside = lookInside(type, buffer.subarray(0, bytesRead));
    if ('fault' in inside) return inside;

    if (await scanner.isHarmful(createReadStream(place), signal)) return { fault: 'harmful' };
    const { type: real } = inside;
    const done =
      fileKindOf(real) === 'pdf'
        ? await drawPages(id, { file: place, folder: made }, tools)
        : await converters.convert({ path: place, type: real, folder: made, signal });
    if ('fault' in done) return done;
    const original = { name: 'original', type: real, path: place } as const;
    return { copies: [], ...done, original, checksum: sum.digest() };
  } finally {
    await file.close();
  }
}

interface Whole {
  /** Those of a book are in their place already. */
  readonly copies: readonly Copy[];
  readonly measures: Measures | BookMeasures;
  readonly original: Kept & { readonly type: KeptType };
  /** The ordinary SHA-256 of the whole file, by which anybody can prove in fifty years that it is still the same. */
  readonly checksum: Uint8Array<ArrayBuffer>;
}

/** Hands on what it reads, after it has written it down. */
async function* putDown(
  { file, sum }: { readonly file: FileHandle; readonly sum: Hash },
  content: AsyncIterable<Uint8Array>,
) {
  for await (const piece of content) {
    sum.update(piece);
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
