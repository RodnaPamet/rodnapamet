import { createServer, type Server, type Socket } from 'node:net';
import { TEST_FILE, type Scanner } from '../scanner.ts';

/** Later than any time in a test, so that the list never grows old by itself. */
const LIST_MADE = new Date('2099-12-30T09:24:10Z');

/** Knows a single harmful file, which does no harm: the one for trying scanners. */
export const testScanner: Scanner = {
  isHarmful: async (content, signal) => {
    let isThere = false;
    let end: Uint8Array = Buffer.alloc(0);
    for await (const piece of content) {
      signal.throwIfAborted();
      const here = Buffer.concat([end, piece]);
      isThere = isThere || here.includes(TEST_FILE);
      end = here.subarray(-TEST_FILE.length);
    }
    return isThere;
  },
  knowsUntil: () => Promise.resolve(LIST_MADE),
};

/** Speaks like ClamAV and knows no more than the scanner above. */
export function scannerServer(): Server {
  return createServer((socket) => {
    answerOf(socket)
      .then((answer) => {
        socket.end(`${answer}\0`);
      })
      .catch(() => {
        socket.destroy();
      });
  });
}

async function answerOf(socket: Socket): Promise<string> {
  const { signal } = new AbortController();
  const next = readerOf(socket);
  let command = '';
  while (!command.endsWith('\0')) command += (await next(1)).toString();
  if (command === 'zVERSION\0') return 'ClamAV 1.5.1/27890/Wed Dec 30 09:24:10 2099';
  if (command !== 'zINSTREAM\0') throw new Error('This is not a question to a scanner.');
  const isHarmful = await testScanner.isHarmful(contentOf(next), signal);
  return `stream: ${isHarmful ? 'Test.File FOUND' : 'OK'}`;
}

/** Waits until so many bytes have arrived. */
function readerOf(socket: Socket): (length: number) => Promise<Buffer> {
  const pieces = socket[Symbol.asyncIterator]() as AsyncIterator<Buffer, undefined>;
  let waiting: Buffer = Buffer.alloc(0);
  return async (length) => {
    while (waiting.length < length) {
      const { value } = await pieces.next();
      if (!value) throw new Error('The connection has ended before the file.');
      waiting = Buffer.concat([waiting, value]);
    }
    const taken = waiting.subarray(0, length);
    waiting = waiting.subarray(length);
    return taken;
  };
}

async function* contentOf(next: (length: number) => Promise<Buffer>): AsyncGenerator<Uint8Array> {
  for (;;) {
    const length = (await next(4)).readUInt32BE();
    if (length === 0) return;
    yield await next(length);
  }
}
