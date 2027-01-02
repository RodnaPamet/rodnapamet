import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { HEAD_SIZE, lookInside } from '@rodnapamet/domain';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { localConverters } from '../src/converters/local.ts';
import { hostileFiles, wav, type Bait, type Ending, type Hostile } from './hostile.ts';

/**
 * Files that were made to do harm come to nothing, and here without the lock that is around our programs on a server.
 * So each of them has to fail twice: at the program that opens it, and at the lock, which "worker converters" tries
 * with a program that does its worst (deploy/try.sh).
 */

const { signal } = new AbortController();
const converters = localConverters({ isLocked: false });
/** Whatever needs longer was made to need it. The worker waits for minutes, and then gives up as well. */
const SECONDS = 40;

let home = '';
let callers = 0;
const server = createServer((caller) => {
  callers += 1;
  caller.destroy();
});
let files: readonly Hostile[] = [];

beforeAll(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'hostile-'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const bait: Bait = {
    server: `127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    picture: path.join(home, 'bait.png'),
    sound: path.join(home, 'bait.wav'),
    drawing: path.join(home, 'bait.txt'),
  };
  const green = { width: 200, height: 200, channels: 3, background: '#0f0' } as const;
  await sharp({ create: green }).png().toFile(bait.picture);
  await writeFile(bait.sound, wav());
  await writeFile(bait.drawing, '0 1 0 rg 0 0 200 200 re f');
  const mp3 = path.join(home, 'a.mp3');
  await promisify(execFile)('ffmpeg', ['-loglevel', 'error', '-i', bait.sound, mp3]);
  files = await hostileFiles(bait, await readFile(mp3));
});

afterAll(async () => {
  server.close();
  await rm(home, { recursive: true });
});

/** What is in a picture that has one colour. */
async function colourOf(file: string): Promise<string> {
  const { channels } = await sharp(file).removeAlpha().toColourspace('srgb').stats();
  const shares = [0, 1, 2].map((at) => (channels[at] ?? channels[0])?.mean ?? 0);
  return `#${shares.map((share) => Math.round(share / 17).toString(16)).join('')}`;
}

async function endingOf({ announced, bytes }: Hostile): Promise<Ending> {
  const folder = await mkdtemp(path.join(home, 'folder-'));
  const file = path.join(folder, 'original');
  await writeFile(file, bytes);
  const made = await converters.convert({ path: file, type: announced, folder, signal });
  if ('fault' in made) return made.fault;
  for (const copy of made.copies)
    expect((await readFile(copy.path)).toString('latin1')).not.toMatch(/script|php|http:/u);
  const [first] = made.copies;
  if (first?.type === 'image/webp') return { colour: await colourOf(first.path) };
  return { seconds: (made.measures as { readonly seconds: number }).seconds };
}

const NAMES = [
  'a drawing that asks for other files, sent as a PNG',
  'a drawing with a word that stands for a whole file',
  'a PNG that says it has 90,000 points on each side',
  'a PNG with a remark that becomes 200 MB',
  'a PNG whose colours become 200 MB',
  'a TIFF whose pictures never end',
  'a photograph with a program in its remark, and a web page and an archive behind it',
  'a web page that begins like a photograph',
  'a PDF that starts programs, sends forms and holds a file',
  'a PDF whose page is in another file, and on another server',
  'a PDF whose pages are among their own pages',
  'a PDF that says it has a thousand million pages',
  'a PDF with a picture that is drawn with itself',
  'a PDF whose page becomes 200 MB',
  'a PDF with a page as large as a country',
  'a list of other files, sent as a PDF',
  'a program, sent as a PDF',
  'a list of sounds on another server',
  'a list of other files',
  'the words with which a telephone is called',
  'a recording whose sound is in another file',
  'a recording that says it has 4 GB',
  'a recording with a cover of 60,000 points on each side',
];

it('are all tried', () => {
  expect(files.map(({ name }) => name)).toEqual(NAMES);
});

it.each(NAMES)(
  '%s comes to nothing',
  async (name) => {
    const file = files.find((one) => one.name === name);
    if (!file) return expect.fail('There is no such file.');
    const { announced, bytes, seen, ending, counted } = file;

    expect(lookInside(announced, bytes.subarray(0, HEAD_SIZE))).toEqual(
      seen ? { fault: seen } : { type: announced },
    );
    expect(await endingOf(file)).toEqual(ending);
    if (announced === 'application/pdf') {
      const folder = await mkdtemp(path.join(home, 'pages-'));
      const whole = path.join(folder, 'original');
      await writeFile(whole, bytes);
      const pages = await converters.pagesOf({ path: whole, folder, signal });
      expect('fault' in pages ? pages.fault : undefined).toBe(counted);
    }
    expect(callers).toBe(0);
    const outside = (await readdir(home)).filter((one) => !/^(?:folder|pages)-/u.test(one));
    expect(outside.sort()).toEqual(['a.mp3', 'bait.png', 'bait.txt', 'bait.wav']);
  },
  SECONDS * 1000,
);
