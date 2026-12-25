import type { Database } from '@rodnapamet/db';
import type { Clock } from '../clock.ts';
import type { Quarantine } from '../quarantine.ts';
import { keyOf } from './files.ts';
import { fingerprintOf } from './fingerprint.ts';

/**
 * Whether what has arrived is what the member has chosen, down to the last byte. Reading a large file takes
 * a while, so no transaction is open meanwhile. Whoever asks a second time changes nothing.
 */
export async function checkFile(
  id: string,
  {
    database,
    clock,
    quarantine,
    signal,
  }: {
    readonly database: Pick<Database, 'withSystem'>;
    readonly clock: Clock;
    readonly quarantine: Quarantine;
    readonly signal: AbortSignal;
  },
): Promise<void> {
  const arrived = { id, state: 'arrived' } as const;
  const file = await database.withSystem('Reads what a file should be', (tx) =>
    tx.archiveFile.findFirst({ where: arrived, select: { size: true, fingerprint: true } }),
  );
  if (!file) return;

  const content = await quarantine.read(keyOf(id));
  const found = content && (await fingerprintOf(until(signal, content)));
  const isTheSame =
    found?.size === file.size && Buffer.compare(found.fingerprint, file.fingerprint) === 0;
  await database.withSystem('Writes down whether a file has arrived whole', (tx) =>
    tx.archiveFile.updateMany({
      where: arrived,
      data: { state: isTheSame ? 'ready' : 'refused', checkedAt: clock.now() },
    }),
  );
  if (!isTheSame) await quarantine.remove(keyOf(id));
}

/** Ends with a mistake when the time is over, so that a large file does not hold up a server that has to go. */
async function* until(signal: AbortSignal, content: AsyncIterable<Uint8Array>) {
  for await (const piece of content) {
    signal.throwIfAborted();
    yield piece;
  }
}
