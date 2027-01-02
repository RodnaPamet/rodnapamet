import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { buffer } from 'node:stream/consumers';
import { LARGEST_FILE } from '@rodnapamet/domain';
import { expect, it, onTestFinished } from 'vitest';
import { clamdScanner } from '../src/scanner-clamd.ts';
import { isAwake, TEST_FILE, type Scanner } from '../src/scanner.ts';
import { scannerServer, testScanner } from '../src/testing/index.ts';
import { asStream } from './archive/tools.ts';

const { signal } = new AbortController();

async function urlOf(server: Server): Promise<URL> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.close();
  });
  return new URL(`tcp://127.0.0.1:${String((server.address() as AddressInfo).port)}`);
}

/** A scanner that says this, whatever it is asked. */
const saying = (answer: string) =>
  urlOf(
    createServer((socket) => {
      socket.on('error', () => undefined).resume();
      socket.end(answer);
    }),
  );

const long = Buffer.alloc(3 * 1024 * 1024, 'a long recording ');

it.each<[string, () => Promise<Scanner>]>([
  ['the scanner of the tests', () => Promise.resolve(testScanner)],
  ['ClamAV', async () => clamdScanner(await urlOf(scannerServer()))],
])('%s finds a harmful file wherever it is', async (_, open) => {
  const scanner = await open();
  const isHarmful = (...pieces: Uint8Array[]) => scanner.isHarmful(asStream(...pieces), signal);

  expect(await isHarmful(TEST_FILE)).toBe(true);
  expect(await isHarmful(long, TEST_FILE, long)).toBe(true);
  expect(await isHarmful(TEST_FILE.subarray(0, 30), TEST_FILE.subarray(30))).toBe(true);
  expect(await isHarmful(Buffer.alloc(0), TEST_FILE)).toBe(true);
  expect(await isHarmful(long)).toBe(false);
  expect(await isHarmful()).toBe(false);
  expect(await isAwake(scanner, signal)).toBe(true);
  expect(await scanner.knowsUntil(signal)).toEqual(new Date('2099-12-30T09:24:10Z'));
});

it('says from when its newest list is, and fails when it has none', async () => {
  const ask = async (answer: string) => clamdScanner(await saying(answer)).knowsUntil(signal);

  // The day of the month has two places.
  expect(await ask('ClamAV 1.5.1/27892/Fri Jan  1 08:05:59 2027\0')).toEqual(
    new Date('2027-01-01T08:05:59Z'),
  );
  for (const answer of ['', 'ClamAV 1.5.1\0', 'ClamAV 1.5.1/0/\0', 'UNKNOWN COMMAND. ERROR\0']) {
    await expect(ask(answer), answer).rejects.toThrow('The scanner has no list');
  }
});

it('asks as ClamAV wants to be asked, and hides no piece behind an empty one', async () => {
  const heard = Promise.withResolvers<Buffer>();
  const url = await urlOf(
    createServer((socket) => {
      const pieces: Buffer[] = [];
      socket.on('data', (piece) => {
        pieces.push(piece);
        const all = Buffer.concat(pieces);
        if (!all.subarray(-4).equals(Buffer.alloc(4))) return;
        heard.resolve(all);
        socket.end('stream: OK\0');
      });
    }),
  );

  const content = asStream(Buffer.from('one'), Buffer.alloc(0), Buffer.from('three'));
  expect(await clamdScanner(url).isHarmful(content, signal)).toBe(false);
  expect(await heard.promise).toEqual(
    Buffer.from('zINSTREAM\0\0\0\0\u0003one\0\0\0\u0005three\0\0\0\0'),
  );
});

it('believes only the two answers that ClamAV gives after it has looked', async () => {
  const ask = async (answer: string) =>
    clamdScanner(await saying(answer)).isHarmful(asStream(TEST_FILE), signal);

  expect(await ask('stream: Win.Trojan.Broker-OK FOUND\0')).toBe(true);
  expect(await ask('stream: OK\0')).toBe(false);
  for (const answer of [
    '',
    'OK\0',
    'stream: OK, or so I think\0',
    'stream: FOUND\0',
    'stream: Something.OK\0',
    'INSTREAM size limit exceeded. ERROR\0',
    'stream: Can not allocate memory ERROR\0',
  ]) {
    await expect(ask(answer), answer).rejects.toThrow('The scanner could not look at a file');
  }
});

it('fails when the scanner is away, stops in the middle or says nothing', async () => {
  const sockets: Socket[] = [];
  const silent = await urlOf(createServer((socket) => sockets.push(socket)));
  const deaf = await urlOf(createServer((socket) => socket.destroy()));
  const closed = createServer();
  const away = await urlOf(closed);
  await new Promise((resolve) => closed.close(resolve));

  const ask = (url: URL) => clamdScanner(url, 100).isHarmful(asStream(long, long, long), signal);
  await expect(ask(away)).rejects.toMatchObject({ code: 'ECONNREFUSED' });
  await expect(ask(deaf)).rejects.toThrow();
  await expect(ask(silent)).rejects.toThrow('The scanner has not answered.');
  expect(sockets).toHaveLength(1);
});

it('stops when the worker has to stop, or when the file cannot be read', async () => {
  const url = await urlOf(scannerServer());
  const stop = new AbortController();
  async function* broken(work: () => Promise<void>) {
    yield long;
    await work();
    yield long;
  }

  await expect(
    clamdScanner(url).isHarmful(
      broken(() => {
        stop.abort();
        return Promise.resolve();
      }),
      stop.signal,
    ),
  ).rejects.toMatchObject({ name: 'AbortError' });
  await expect(
    clamdScanner(url).isHarmful(
      broken(() => Promise.reject(new Error('The storage is away.'))),
      signal,
    ),
  ).rejects.toThrow('The storage is away.');
  await expect(testScanner.isHarmful(asStream(long), stop.signal)).rejects.toMatchObject({
    name: 'AbortError',
  });
});

it('is asleep if it lets everything pass, or nothing', async () => {
  for (const always of [true, false]) {
    const scanner: Scanner = {
      ...testScanner,
      isHarmful: async (content) => {
        await buffer(content);
        return always;
      },
    };
    expect(await isAwake(scanner, signal)).toBe(false);
  }
});

it('hangs up on somebody who asks for something else', async () => {
  const url = await urlOf(scannerServer());
  const { connect } = await import('node:net');
  const socket = connect(Number(url.port), url.hostname);
  socket.end('zSHUTDOWN\0');
  await expect(buffer(socket)).resolves.toEqual(Buffer.alloc(0));
});

it('is set up to look at the largest file that can arrive', () => {
  const settings = readFileSync(
    new URL('../../../deploy/scanner/clamd.conf', import.meta.url),
    'utf8',
  );
  const most = Math.max(...Object.values(LARGEST_FILE));

  // Above its limits ClamAV says that everything is fine.
  for (const name of ['StreamMaxLength', 'MaxFileSize', 'MaxScanSize']) {
    const megabytes = new RegExp(String.raw`^${name} (\d+)M$`, 'mu').exec(settings)?.[1];
    expect(Number(megabytes) * 1024 ** 2, name).toBeGreaterThanOrEqual(most);
  }
});
