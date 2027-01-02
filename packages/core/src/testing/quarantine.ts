import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { systemClock, type Clock } from '../clock.ts';
import { checkedKey, checkedType } from '../files.ts';
import { ADDRESS_MINUTES, type ArrivedPart, type Quarantine, type Upload } from '../quarantine.ts';

/** Files that wait in memory, and are gone when the test ends. */
export interface MemoryQuarantine extends Quarantine {
  /** What happens when a browser sends bytes to an address: the status with which the storage answers. */
  readonly receive: (address: string, bytes: Uint8Array) => Promise<number>;
}

interface Waiting extends Upload {
  readonly since: Date;
  readonly parts: Map<number, ArrivedPart & { readonly bytes: Uint8Array }>;
}

export function memoryQuarantine(clock: Clock = systemClock): MemoryQuarantine {
  const waiting = new Map<string, Waiting>();
  const files = new Map<string, { readonly bytes: Uint8Array; readonly since: Date }>();
  const found = ({ key, id }: Upload) => {
    const upload = waiting.get(id);
    return upload?.key === checkedKey(key) ? upload : undefined;
  };
  const promised = <T>(work: () => T): Promise<T> => Promise.resolve().then(work);

  return {
    begin: (key, type) =>
      promised(() => {
        checkedType(type);
        const id = randomUUID();
        waiting.set(id, { key: checkedKey(key), id, since: clock.now(), parts: new Map() });
        return id;
      }),
    address: ({ id }, { number, size }) =>
      promised(() => {
        const until = clock.now().getTime() + ADDRESS_MINUTES * 60 * 1000;
        return `https://quarantine.invalid/${id}/${number}/${size}/${until}`;
      }),
    receive: (address, bytes) =>
      promised(() => {
        const [id = '', number, size, until] = new URL(address).pathname.split('/').slice(1);
        const upload = waiting.get(id);
        if (!upload) return 404;
        if (Number(size) !== bytes.length || Number(until) < clock.now().getTime()) return 403;
        const part = { number: Number(number), size: bytes.length, tag: randomUUID() };
        upload.parts.set(part.number, { ...part, bytes: Uint8Array.from(bytes) });
        return 200;
      }),
    parts: (upload) =>
      promised(() => {
        const there = found(upload);
        return (
          there &&
          [...there.parts.values()]
            .map(({ number, size, tag }) => ({ number, size, tag }))
            .sort((one, other) => one.number - other.number)
        );
      }),
    finish: (upload, parts) =>
      promised(() => {
        const there = found(upload);
        if (!there) return;
        const bytes = parts.map(({ number, tag }) => {
          const part = there.parts.get(number);
          if (part?.tag !== tag) throw new Error('The storage does not know this part.');
          return part.bytes;
        });
        files.set(upload.key, { bytes: Buffer.concat(bytes), since: clock.now() });
        waiting.delete(upload.id);
      }),
    giveUp: (upload) =>
      promised(() => {
        if (found(upload)) waiting.delete(upload.id);
      }),
    put: async (key, { path, type }) => {
      checkedType(type);
      files.set(checkedKey(key), { bytes: await readFile(path), since: clock.now() });
    },
    size: (key) => promised(() => files.get(checkedKey(key))?.bytes.length),
    read: (key) =>
      promised(() => {
        const file = files.get(checkedKey(key));
        return file && inPieces(file.bytes);
      }),
    remove: (key) =>
      promised(() => {
        files.delete(checkedKey(key));
      }),
    unfinished: async function* () {
      yield* await promised(() =>
        [...waiting.values()].map(({ key, id, since }) => ({ key, id, since })),
      );
    },
    finished: async function* () {
      yield* await promised(() => [...files].map(([key, { since }]) => ({ key, since })));
    },
  };
}

/** A storage sends a file in pieces of any length, and never where one of its parts ended. */
async function* inPieces(bytes: Uint8Array): AsyncIterable<Uint8Array> {
  const LENGTH = 7919;
  for (let from = 0; from < bytes.length; from += LENGTH) {
    yield await Promise.resolve(bytes.slice(from, from + LENGTH));
  }
}
