import { emit, type Database } from '@rodnapamet/db';
import { HEAD_SIZE, lookInside, type FileFault, type FileType } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Quarantine } from '../quarantine.ts';
import type { Scanner } from '../scanner.ts';
import { keyOf } from './files.ts';
import { fingerprintOf } from './fingerprint.ts';

export interface CheckTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
  readonly quarantine: Quarantine;
  readonly scanner: Scanner;
  readonly signal: AbortSignal;
}

/**
 * Looks at what has arrived: whether it is what the member has chosen, down to the last byte, whether it is of the
 * kind that it says it is, and whether it would do harm. Reading a large file takes a while, so no transaction is
 * open meanwhile. Whoever asks a second time changes nothing.
 */
export async function checkFile(id: string, tools: CheckTools): Promise<void> {
  const { database, clock, quarantine } = tools;
  const arrived = { id, state: 'arrived' } as const;
  const file = await database.withSystem('Reads what a file should be', (tx) =>
    tx.archiveFile.findFirst({
      where: arrived,
      select: { itemId: true, type: true, size: true, fingerprint: true },
    }),
  );
  if (!file) return;

  const found = await lookAt(id, { ...file, type: file.type as FileType }, tools);
  const isRefused = 'fault' in found;
  const isWritten = await database.withSystem(
    'Writes down what is wrong with a file',
    async (tx) => {
      const { count } = await tx.archiveFile.updateMany({
        where: arrived,
        data: { ...found, state: isRefused ? 'refused' : 'ready', checkedAt: clock.now() },
      });
      if (count === 1) await emit(tx, { name: 'archive_item.file_checked', about: file.itemId });
      return count === 1;
    },
  );
  // If we are stopped before this line, whoever tidies the storage takes it away.
  if (isRefused && isWritten) await quarantine.remove(keyOf(id));
}

/** What the member has told us about a file. */
interface Announced {
  readonly type: FileType;
  readonly size: number;
  readonly fingerprint: Uint8Array;
}

/** Its real type, or the first thing that is wrong with it. A finished file cannot change while we read it twice. */
async function lookAt(
  id: string,
  { type, size, fingerprint }: Announced,
  { quarantine, scanner, signal }: CheckTools,
): Promise<{ readonly type: FileType } | { readonly fault: FileFault }> {
  const key = keyOf(id);
  const beginning: Uint8Array[] = [];
  const content = await quarantine.read(key);
  const found = content && (await fingerprintOf(keeping(beginning, until(signal, content))));
  const isTheSame = found?.size === size && Buffer.compare(found.fingerprint, fingerprint) === 0;
  if (!isTheSame) return { fault: 'incomplete' };

  const inside = lookInside(type, Buffer.concat(beginning).subarray(0, HEAD_SIZE));
  if ('fault' in inside) return inside;

  const again = await quarantine.read(key);
  if (!again) return { fault: 'incomplete' };
  return (await scanner.isHarmful(until(signal, again), signal)) ? { fault: 'harmful' } : inside;
}

/** Hands on what it reads, and keeps the pieces with the first bytes. */
async function* keeping(beginning: Uint8Array[], content: AsyncIterable<Uint8Array>) {
  let size = 0;
  for await (const piece of content) {
    if (size < HEAD_SIZE) beginning.push(piece);
    size += piece.length;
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
