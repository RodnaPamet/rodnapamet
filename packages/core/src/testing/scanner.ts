import { createServer, type Server, type Socket } from 'node:net';
import { TEST_FILE, type Scanner } from '../scanner.ts';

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
};

/** Speaks like ClamAV and knows no more than the scanner above. */
export function scannerServer(): Server {
  return createServer((socket) => {
    const { signal } = new AbortController();
    testScanner
      .isHarmful(contentOf(socket), signal)
      .then((isHarmful) => {
        socket.end(`stream: ${isHarmful ? 'Test.File FOUND' : 'OK'}\0`);
      })
      .catch(() => {
        socket.destroy();
      });
  });
}

async function* contentOf(socket: Socket): AsyncGenerator<Uint8Array> {
  const pieces = socket[Symbol.asyncIterator]() as AsyncIterator<Buffer, undefined>;
  let waiting: Buffer = Buffer.alloc(0);
  const next = async (length: number) => {
    while (waiting.length < length) {
      const { value } = await pieces.next();
      if (!value) throw new Error('The connection has ended before the file.');
      waiting = Buffer.concat([waiting, value]);
    }
    const taken = waiting.subarray(0, length);
    waiting = waiting.subarray(length);
    return taken;
  };
  const command = await next(10);
  if (command.toString() !== 'zINSTREAM\0') throw new Error('This is not a question to a scanner.');
  for (;;) {
    const length = (await next(4)).readUInt32BE();
    if (length === 0) return;
    yield await next(length);
  }
}
