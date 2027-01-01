import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { crc32 } from 'node:zlib';
import { LONGEST_RECORDING, MOST_PAGES, type FileType, type HiddenPlace } from '@rodnapamet/domain';
import sharp from 'sharp';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { filterFor, isProcessor, type Processor } from '../src/converters/filter.ts';
import type { Converters } from '../src/converters/index.ts';
import { convertersWith, localConverters } from '../src/converters/local.ts';
import { flagPage, pdfOf, type PdfPage } from '../src/converters/pdf.ts';
import { commandOf, runner, type End, type Run } from '../src/converters/run.ts';
import { READABLE, SAMPLES } from '../src/converters/samples.ts';

const { signal } = new AbortController();
const converters = localConverters({ isLocked: false });

async function newFolder(): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), 'converters-'));
  onTestFinished(() => rm(folder, { recursive: true }));
  return folder;
}

/** Converts these bytes, and reads what came of them. */
async function convert(
  bytes: Uint8Array,
  type: FileType,
  tools = converters,
  how: Partial<Pick<Parameters<typeof converters.convert>[0], 'hidden' | 'muted' | 'page'>> = {},
) {
  const folder = await newFolder();
  const file = path.join(folder, 'original');
  await writeFile(file, bytes);
  const made = await tools.convert({ path: file, type, folder, signal, ...how });
  if ('fault' in made) return { ...made, folder };
  const copies = Object.fromEntries(made.copies.map((copy) => [copy.name, copy.path]));
  return { ...made, files: copies, folder };
}

/** Red above and blue below. */
const flag = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#f00' } }).composite([
    {
      input: {
        create: { width, height: Math.round(height / 2), channels: 3, background: '#00f' },
      },
      gravity: 'south',
    },
  ]);

/** The colours at the top and at the bottom of a picture. */
async function coloursOf(file = '') {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const colour = (at: number) =>
    [...data.subarray(at, at + 3)].map((part) => (part > 128 ? 'f' : '0')).join('');
  return [colour(0), colour(data.length - info.channels)];
}

describe('a picture', () => {
  it('gets its copies the right way up, and they tell nothing of where it was taken', async () => {
    // As a telephone does it that was held upright: the picture lies on its side.
    const lying = await sharp(await flag(1000, 3000).png().toBuffer())
      .rotate(270)
      .toBuffer();
    const bytes = await sharp(lying)
      .withMetadata({ orientation: 6 })
      .withExifMerge({
        IFD0: { Make: 'Телефон', Artist: 'Донка Примерова' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '42/1 40/1 0/1' },
      })
      .withIccProfile('p3')
      .jpeg()
      .toBuffer();
    expect(await sharp(bytes).metadata()).toMatchObject({ width: 3000, orientation: 6 });

    const made = await convert(bytes, 'image/jpeg');

    expect(made).toMatchObject({ measures: { width: 1000, height: 3000 } });
    if ('fault' in made) return expect.fail(made.fault);
    for (const [name, height] of Object.entries({ small: 480, medium: 1200, large: 2600 })) {
      const copy = await sharp(made.files[name]).metadata();
      expect(copy).toMatchObject({ format: 'webp', width: Math.round(height / 3), height });
      const { exif, icc, xmp, iptc, orientation } = copy;
      expect({ exif, icc, xmp, iptc, orientation }).toEqual({});
      expect(await coloursOf(made.files[name])).toEqual(['f00', '00f']);
    }
  });

  it('from a telephone that was held upright hides a place where somebody has seen it', async () => {
    const face = await sharp({
      create: { width: 80, height: 80, channels: 3, background: 'black' },
    })
      .png()
      .toBuffer();
    const upright = await sharp({
      create: { width: 1000, height: 3000, channels: 3, background: 'white' },
    })
      .composite([{ input: face, left: 260, top: 560 }])
      .png()
      .toBuffer();
    const bytes = await sharp(await sharp(upright).rotate(270).toBuffer())
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const darkest = async (hidden: readonly HiddenPlace[]) => {
      const made = await convert(bytes, 'image/jpeg', converters, { hidden });
      if ('fault' in made) return expect.fail(made.fault);
      const { channels } = await sharp(made.files['medium']).stats();
      return channels[0]?.min;
    };

    expect(await darkest([])).toBeLessThan(20);
    expect(await darkest([{ x: 300, y: 200, radius: 60 }])).toBeGreaterThan(100);
  });

  it('of an iPhone gets them as well', async () => {
    const [iphone] = SAMPLES;
    const made = await convert(iphone?.bytes ?? Buffer.of(), 'image/heic');

    expect(made).toMatchObject({ measures: { width: 48, height: 64 } });
    if ('fault' in made) return expect.fail(made.fault);
    expect(Object.keys(made.files)).toEqual(['small']);
    expect(await coloursOf(made.files['small'])).toEqual(['f00', '00f']);
    expect(await readFile(made.files['small'] ?? '', 'latin1')).not.toContain('Telefon');
  });

  it.each(['png', 'webp', 'tiff'] as const)('may be a %s', async (format) => {
    const made = await convert(await flag(600, 90).toFormat(format).toBuffer(), `image/${format}`);
    expect(made).toMatchObject({ measures: { width: 600, height: 90 } });
  });

  it.each([3, 1] as const)(
    'shows nobody a hidden place, and everything around it (%s colours)',
    async (channels) => {
      // Black and white stripes of 40 points, so that every place of the picture has something to see.
      const stripes = Buffer.alloc(3000 * 1500 * channels, 0);
      for (let at = 0; at < stripes.length; at += 1)
        if (Math.floor((Math.floor(at / channels) % 3000) / 40) % 2) stripes[at] = 255;
      const bytes = await sharp(stripes, { raw: { width: 3000, height: 1500, channels } })
        .png()
        .toBuffer();
      const face = { x: 500, y: 500, radius: 100 };
      const atTheEdge = { x: 1000, y: 0, radius: 60 };

      const hidden = [face, atTheEdge];
      const made = await convert(bytes, 'image/png', converters, { hidden });

      if ('fault' in made) return expect.fail(made.fault);
      expect(Object.keys(made.files)).toEqual(['small', 'medium', 'large']);
      for (const file of Object.values(made.files)) {
        const { data, info } = await sharp(file)
          .greyscale()
          .raw()
          .toBuffer({ resolveWithObject: true });
        /** How far black and white are from each other along a row, in thousandths of the picture. */
        const contrast = (y: number, from: number, to: number) => {
          const start = Math.min(info.height - 1, Math.round((y / 1000) * info.height));
          const row = data.subarray(start * info.width, (start + 1) * info.width);
          const seen = row.subarray((from / 1000) * info.width, (to / 1000) * info.width);
          return Math.max(...seen) - Math.min(...seen);
        };
        for (const [y, from, to] of [
          [500, 401, 599],
          [310, 475, 525],
          [0, 941, 1000],
        ] as const)
          expect(contrast(y, from, to)).toBeLessThan(60);
        for (const [y, from, to] of [
          [500, 340, 398],
          [280, 460, 540],
          [500, 602, 660],
          [0, 880, 938],
          [990, 941, 1000],
        ] as const)
          expect(contrast(y, from, to)).toBeGreaterThan(200);
      }
    },
  );

  it('is broken if a part of it is missing, or if it only begins like one', async () => {
    const whole = await flag(900, 900).jpeg().toBuffer();
    const half = whole.subarray(0, whole.length / 2);
    expect(await convert(half, 'image/jpeg')).toMatchObject({ fault: 'broken' });
    const text = Buffer.concat([whole.subarray(0, 20), Buffer.from('Мила бабо')]);
    expect(await convert(text, 'image/jpeg')).toMatchObject({ fault: 'broken' });
    expect(await convert(text, 'image/heic')).toMatchObject({ fault: 'broken' });
  });

  it('is too large if it only says so: nobody unpacks it to find out', async () => {
    const bomb = await flag(10, 10).png().toBuffer();
    // The size stands at the beginning, with a sum that has to fit.
    bomb.writeUInt32BE(40_000, 16);
    bomb.writeUInt32BE(40_000, 20);
    bomb.writeUInt32BE(crc32(bomb.subarray(12, 29)), 29);
    expect(await convert(bomb, 'image/png')).toMatchObject({ fault: 'too_large' });
  });
});

describe('a recording', () => {
  const ffmpeg = (...args: string[]) =>
    promisify(execFile)('ffmpeg', ['-loglevel', 'error', '-y', ...args]);
  /** Two seconds, the first one silent, with a name and a place that somebody's telephone wrote into it. */
  const TONE = ['-f', 'lavfi', '-i', 'sine=440:duration=1,adelay=1000'];
  const NAMES = ['-metadata', 'title=Разговор с баба Донка', '-metadata', 'location=+42.67+23.32/'];
  async function made(file: string, ...args: string[]) {
    const whole = path.join(await newFolder(), file);
    await ffmpeg(...TONE, ...args, whole);
    return readFile(whole);
  }

  it.each<[string, FileType]>([
    ['tone.m4a', 'audio/mp4'],
    ['tone.mp3', 'audio/mpeg'],
    ['tone.ogg', 'audio/ogg'],
    ['tone.flac', 'audio/flac'],
    ['tone.webm', 'audio/webm'],
    ['tone.aac', 'audio/aac'],
    ['tone.wav', 'audio/wav'],
  ])('can be heard everywhere, whatever it was: %s', async (file, type) => {
    const copy = await convert(await made(file, ...NAMES), type);

    if ('fault' in copy) return expect.fail(copy.fault);
    const { seconds, wave } = copy.measures as { seconds: number; wave: Uint8Array };
    expect(seconds).toBe(2);
    expect(Math.max(...wave.slice(0, 40))).toBeLessThan(5);
    expect(Math.min(...wave.slice(60, 90))).toBeGreaterThan(200);
    const sound = await readFile(copy.files['sound'] ?? '');
    expect(sound.toString('utf8')).not.toMatch(/Донка|42\.67/u);
    // Its table of contents comes first, so that it begins at once.
    expect(sound.indexOf('moov')).toBeLessThan(sound.indexOf('mdat'));
  });

  it.each<[string, FileType, readonly string[]]>([
    ['talk.mp3', 'audio/mpeg', []],
    // All of it is one piece, which begins before anything is muted.
    ['talk.flac', 'audio/flac', ['-ar', '8000', '-frame_size', '40000']],
  ])('is silent where somebody has muted it, and nowhere else: %s', async (name, type, how) => {
    const talk = path.join(await newFolder(), name);
    await ffmpeg('-f', 'lavfi', '-i', 'sine=440:duration=5', ...how, talk);
    const muted = [
      { from: 1, to: 2 },
      { from: 4, to: 5 },
    ];

    const copy = await convert(await readFile(talk), type, converters, { muted });

    if ('fault' in copy) return expect.fail(copy.fault);
    const heard = path.join(copy.folder, 'heard.raw');
    await ffmpeg('-i', copy.files['sound'] ?? '', '-ac', '1', '-ar', '1000', '-f', 's16le', heard);
    const bytes = await readFile(heard);
    /** How loud it is at most between two moments. */
    const loudest = (from: number, to: number) => {
      let most = 0;
      for (let at = from * 1000; at < to * 1000; at += 1)
        most = Math.max(most, Math.abs(bytes.readInt16LE(at * 2)));
      return most;
    };
    for (const [from, to] of [
      [1, 2],
      [4, 4.9],
    ] as const)
      expect(loudest(from, to), `${from}`).toBe(0);
    for (const [from, to] of [
      [0.1, 0.6],
      [2.3, 3.6],
    ] as const)
      expect(loudest(from, to), `${from}`).toBeGreaterThan(1000);
    const { seconds, wave } = copy.measures as { seconds: number; wave: Uint8Array };
    expect(seconds).toBe(5);
    // Nobody sees either how loud it was: fifty points for a second.
    expect(Math.max(...wave.slice(50, 100), ...wave.slice(200, 250))).toBe(0);
    expect(Math.min(...wave.slice(115, 180))).toBeGreaterThan(200);
  });

  it('may have a picture, but no film', async () => {
    const cover = ['-f', 'lavfi', '-i', 'color=red:s=64x64:d=1', '-map', '0:a', '-map', '1:v'];
    const picture = ['-frames:v', '1', '-c:v', 'mjpeg', '-disposition:v', 'attached_pic'];
    expect(await convert(await made('a.m4a', ...cover, ...picture), 'audio/mp4')).toHaveProperty(
      'copies',
    );
    expect(await convert(await made('a.mp4', ...cover), 'audio/mp4')).toMatchObject({
      fault: 'film',
    });
  });

  it('is broken without any sound, and if it leads to other files', async () => {
    const film = await made('a.mp4', '-f', 'lavfi', '-i', 'color=red:s=64x64:d=1', '-map', '1:v');
    expect(await convert(film.subarray(0, 60), 'audio/mp4')).toMatchObject({ fault: 'broken' });
    const list = Buffer.from("ffconcat version 1.0\nfile '/etc/passwd'\n");
    expect(await convert(list, 'audio/mpeg')).toMatchObject({ fault: 'broken' });
    const silent = Buffer.from(SAMPLES[1]?.bytes.subarray(0, 44) ?? []);
    expect(await convert(silent, 'audio/wav')).toMatchObject({ fault: 'broken' });
  });

  it('is too large if it never ends', async () => {
    const hour = Buffer.alloc(3600 * 8000 * 2);
    const endless: Run = async ({ program, onOutput }) => {
      if (program === 'ffprobe') onOutput?.(Buffer.from('audio,0\n'));
      else for (let said = 0; said <= LONGEST_RECORDING; said += 3600) onOutput?.(hour);
      return Promise.resolve('done');
    };
    // Whoever says that something is wrong has to convert our samples first.
    const patient: Run = (task) =>
      (task.folder.includes('sample-') ? runner({ isLocked: false }) : endless)(task);
    const copy = await convert(Buffer.from('RIFF'), 'audio/wav', convertersWith(patient));
    expect(copy).toMatchObject({ fault: 'too_large' });
  });
});

describe('a book', () => {
  const RED = '1 0 0';
  const BLUE = '0 0 1';
  const A5 = { width: 420, height: 600 };
  const upright = flagPage(A5, RED, BLUE);
  const wide = flagPage({ width: 600, height: 300 }, BLUE, RED);

  async function count(bytes: Uint8Array, tools = converters) {
    const folder = await newFolder();
    const file = path.join(folder, 'original');
    await writeFile(file, bytes);
    return tools.pagesOf({ path: file, folder, signal });
  }

  it('says how many pages it has, whatever its title says', async () => {
    const title = '/Info<</Title(\\nPages:          7\\n)>>';
    expect(await count(pdfOf([upright, wide, upright], title))).toEqual({ pages: 3 });
  });

  it.each<[number, PdfPage, number, number, readonly string[]]>([
    [1, upright, 1820, 2600, ['f00', '00f']],
    [2, wide, 2600, 1300, ['00f', 'f00']],
    // It lies on its side in the file, and says so.
    [3, { ...wide, more: '/Rotate 180' }, 2600, 1300, ['f00', '00f']],
    // Only the upper half of it is meant to be seen.
    [4, { ...upright, more: '/CropBox[0 315 420 600]' }, 2600, 1765, ['f00', 'f00']],
  ])('becomes pictures, one page at a time: %s', async (page, drawn, width, height, colours) => {
    const pages = [upright, wide, upright, upright].with(page - 1, drawn);
    const made = await convert(pdfOf(pages), 'application/pdf', converters, { page });

    if ('fault' in made) return expect.fail(made.fault);
    expect(made.measures).toEqual({ width, height });
    expect(Object.keys(made.files)).toEqual(['small', 'medium', 'large']);
    for (const file of Object.values(made.files)) expect(await coloursOf(file)).toEqual(colours);
    expect(await sharp(made.files['large']).metadata()).toMatchObject({ format: 'webp', width });
  });

  it('can be read although it brings no letters of its own', async () => {
    const page = { ...A5, drawing: 'BT /F 90 Tf 40 300 Td (Pamet) Tj ET' };
    const made = await convert(pdfOf([page]), 'application/pdf');
    if ('fault' in made) return expect.fail(made.fault);
    const { channels } = await sharp(made.files['medium']).stats();
    expect(channels[0]?.min).toBeLessThan(30);
    expect(channels[0]?.mean).toBeGreaterThan(200);
  });

  it('is locked if it opens only with a password', async () => {
    const lock = `/Encrypt<</Filter/Standard/V 2/R 3/Length 128/P -4/O<${'41'.repeat(32)}>/U<${'42'.repeat(32)}>>>`;
    const bytes = pdfOf([upright], `${lock}/ID[<00><00>]`);
    // Far from the end, so that it does not lie in the first piece that we read.
    const long = Buffer.concat([bytes.subarray(0, 9), Buffer.alloc(200_000, '%\n'), bytes]);
    expect(await count(bytes)).toEqual({ fault: 'locked' });
    expect(await count(long)).toEqual({ fault: 'locked' });
  });

  it('is broken if it only begins like one, or if a page is missing', async () => {
    expect(await count(Buffer.from('%PDF-1.7'))).toEqual({ fault: 'broken' });
    expect(await count(pdfOf([]))).toEqual({ fault: 'broken' });
    const bytes = pdfOf([upright]);
    expect(await convert(bytes, 'application/pdf', converters, { page: 2 })).toMatchObject({
      fault: 'broken',
    });
  });

  it('is too large with more pages than we take', async () => {
    const says = (pages: number): Run => {
      const ours = runner({ isLocked: false });
      return async (task) => {
        if (task.folder.includes('sample-')) return ours(task);
        task.onOutput?.(Buffer.from(`Pages:          ${String(pages)}\n`));
        return Promise.resolve('done');
      };
    };
    const book = Buffer.from('%PDF-1.7');
    expect(await count(book, convertersWith(says(MOST_PAGES)))).toEqual({ pages: MOST_PAGES });
    expect(await count(book, convertersWith(says(MOST_PAGES + 1)))).toEqual({
      fault: 'too_large',
    });
  });
});

describe('a page', () => {
  /** Two lines in black on white, as if they were printed. */
  const page = (...lines: readonly string[]) => {
    const texts = lines.map(
      (line, at) => `<text x="30" y="${String(70 + at * 60)}">${line}</text>`,
    );
    const letters = 'font-size="40" font-family="DejaVu Serif, Liberation Serif"';
    const height = String(60 + lines.length * 60);
    return sharp(
      Buffer.from(
        `<svg width="900" height="${height}"><rect width="900" height="${height}" fill="#fff"/>
          <g ${letters}>${texts.join('')}</g></svg>`,
      ),
    )
      .webp()
      .toBuffer();
  };

  async function read(bytes: Uint8Array, tools = converters): Promise<string> {
    const folder = await newFolder();
    const file = path.join(folder, 'page.webp');
    await writeFile(file, bytes);
    return tools.read({ path: file, folder, signal });
  }

  it('is read line by line', async () => {
    const said = await read(await page('Селото има две чешми', 'и една стара воденица.'));
    expect(said.trim()).toBe('Селото има две чешми\nи една стара воденица.');
  });

  it('says nothing if nothing is written on it', async () => {
    const empty = sharp({ create: { width: 600, height: 400, channels: 3, background: '#fff' } });
    expect((await read(await empty.webp().toBuffer())).trim()).toBe('');
  });

  it('says nothing if the program does not get done with it, but only if it reads others', async () => {
    const ours = runner({ isLocked: false });
    const slow: Run = (task) =>
      task.file.endsWith('page.webp') ? Promise.resolve('stopped') : ours(task);
    expect(await read(READABLE.bytes, convertersWith(slow))).toBe('');
    const missing: Run = (task) =>
      task.program === 'tesseract' ? Promise.resolve('failed') : ours(task);
    await expect(read(READABLE.bytes, convertersWith(missing))).rejects.toThrow('cannot be read');
  });

  it('is not read to the end if it says more than any page', async () => {
    const ours = runner({ isLocked: false });
    const endless: Run = (task) => {
      if (!task.file.endsWith('page.webp')) return ours(task);
      task.onOutput?.(Buffer.alloc(600 * 1024, 'а'));
      return Promise.resolve('done');
    };
    expect(await read(READABLE.bytes, convertersWith(endless))).toBe('');
  });
});

describe('what is said', () => {
  const real = runner({ isLocked: false });
  /** Listens to nothing, and says this instead. */
  const listener = (said: string, end: End = 'done') => {
    const heard: { readonly program: string; readonly args: readonly string[]; size: number }[] =
      [];
    const run: Run = async (task) => {
      if (!task.program.startsWith('/speech/')) return real(task);
      heard.push({ program: task.program, args: task.args, size: (await stat(task.file)).size });
      task.onOutput?.(Buffer.from(said));
      return end;
    };
    return { heard, run, converters: convertersWith(run, '/speech') };
  };
  const hear = async (tools: Converters, part = { from: 600, to: 602 }) => {
    const folder = await newFolder();
    const file = path.join(folder, 'sound');
    await promisify(execFile)('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '605', '-b:a', '8k'],
      ...['-f', 'mp4', file],
    ]);
    return tools.hear({ path: file, folder, signal, part });
  };

  it('is written down with its time in the whole recording', async () => {
    const { converters: tools, heard } = listener(
      'loading …\n0.300 -- 1.250: Родих се в Жеравна.\n1.4 -- 2: Там беше: хубаво -- много.\nRTF: 0.1\n',
    );
    await expect(hear(tools)).resolves.toEqual([
      { begins: 600.3, ends: 601.25, text: 'Родих се в Жеравна.' },
      { begins: 601.4, ends: 602, text: 'Там беше: хубаво -- много.' },
    ]);
    const [{ program, args, size } = { program: '', args: [], size: 0 }] = heard;
    expect(program).toBe('/speech/bin/sherpa-onnx-vad-with-offline-asr');
    expect(args).toContain('--encoder=/speech/encoder.int8.onnx');
    // Two seconds with 16,000 samples of two bytes each, and a few words about them.
    expect(size).toBeGreaterThan(63_000);
    expect(size).toBeLessThan(65_000);
  });

  it('is nothing in a part that the program does not get done with, as long as it hears our voice', async () => {
    const heard = vi.fn<Run>(({ args, onOutput }) => {
      if (args.at(-1)?.includes('sample-') !== true) return Promise.resolve('stopped');
      onOutput?.(Buffer.from('0.1 -- 2.5: Здравейте.'));
      return Promise.resolve('done');
    });
    const run: Run = (task) => (task.program.startsWith('/speech/') ? heard(task) : real(task));
    await expect(hear(convertersWith(run, '/speech'))).resolves.toEqual([]);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('is never nothing because of a program that does not work', async () => {
    await expect(hear(listener('', 'failed').converters)).rejects.toThrow('hears our own voice');
    await expect(hear(converters)).rejects.toThrow('has been set up');
    const withoutSound: Run = (task) =>
      task.program === 'ffmpeg' ? Promise.resolve('failed') : real(task);
    await expect(hear(convertersWith(withoutSound, '/speech'))).rejects.toThrow('our own voice');
  });

  it('is tried together with the others, but not because of a broken picture', async () => {
    const { converters: tools, heard } = listener('0 -- 2: Здравейте.');
    await expect(convert(Buffer.of(1), 'image/png', tools)).resolves.toMatchObject({
      fault: 'broken',
    });
    expect(heard).toHaveLength(0);
    await tools.leaks(signal);
    expect(heard).toHaveLength(1);
    await expect(listener('').converters.leaks(signal)).rejects.toThrow('hears our own voice');
  });
});

describe('programs that do not work', () => {
  const always =
    (end: End, said = ''): Run =>
    ({ onOutput }) => {
      onOutput?.(Buffer.from(said));
      return Promise.resolve(end);
    };

  it.each<End>(['failed', 'stopped', 'too large'])(
    'never make a file look broken, also if they say "%s"',
    async (end) => {
      const broken = convertersWith(always(end));
      const wav = SAMPLES[1]?.bytes ?? Buffer.of();
      await expect(convert(wav, 'audio/wav', broken)).rejects.toThrow('cannot be converted');
      await expect(convert(wav, 'image/heic', broken)).rejects.toThrow('cannot be converted');
      await expect(convert(wav, 'application/pdf', broken)).rejects.toThrow('cannot be converted');
      const task = { path: '/dev/null', folder: await newFolder(), signal };
      await expect(broken.pagesOf(task)).rejects.toThrow('cannot be converted');
    },
  );

  it.each(['', '10', '-1 5', '0 5', '99999 99999', '{"width":5}', 'x'.repeat(70_000)])(
    'are not believed if they say that a picture is "%s"',
    async (said) => {
      const liar = convertersWith(always('done', said));
      await expect(convert(Buffer.of(), 'image/png', liar)).rejects.toThrow('cannot be converted');
    },
  );

  it('are found out by trying them', async () => {
    await expect(convertersWith(always('failed')).leaks(signal)).rejects.toThrow('converted');
    const silent: Run = (task) =>
      task.args.some((argument) => argument.endsWith('intruder.ts'))
        ? Promise.resolve('failed')
        : runner({ isLocked: false })(task);
    await expect(convertersWith(silent).leaks(signal)).rejects.toThrow('locked in');
  });
});

describe('a program that opens files of strangers', () => {
  const run = runner({ isLocked: false });
  const node = async (script: string, more: Partial<Parameters<Run>[0]> = {}) => {
    const said: Buffer[] = [];
    const end = await run({
      ...{ program: process.execPath, args: ['-e', script], folder: await newFolder() },
      ...{ file: '/dev/null', seconds: 20, signal, onOutput: (piece) => said.push(piece) },
      ...more,
    });
    return { end, said: Buffer.concat(said).toString() };
  };

  it('learns nothing from its surroundings', async () => {
    const { said } = await node('console.log(Object.keys(process.env).sort().join())');
    expect(said).toBe('HOME,OMP_THREAD_LIMIT,PATH,TMPDIR\n');
  });

  it('says how it ended', async () => {
    expect(await node('process.exit(0)')).toMatchObject({ end: 'done' });
    expect(await node('process.exit(1)')).toMatchObject({ end: 'failed' });
    expect(await node('process.exit(3)')).toMatchObject({ end: 'too large' });
    expect(await node('process.abort()')).toMatchObject({ end: 'stopped' });
    expect(await node('setTimeout(() => 0, 1e5)', { seconds: 0.3 })).toMatchObject({
      end: 'stopped',
    });
  });

  it('stops when the worker has to stop, and is missed if it is not there', async () => {
    await expect(node('', { signal: AbortSignal.abort() })).rejects.toThrow('aborted');
    await expect(node('', { program: 'no-such-program' })).rejects.toThrow('ENOENT');
    await expect(node('process.exit(127)')).rejects.toThrow('cannot be started');
  });

  it('is locked in on a server: no network, and one folder', () => {
    const task = { program: 'ffmpeg', args: ['-i', 'a b'], file: '/f', folder: '/w', seconds: 5 };
    const command = commandOf(task, '/w/filter').join(' ');
    expect(command).toMatch(/^prlimit --data=\d+ --fsize=\d+ --core=0 --cpu=20 -- setpriv /u);
    expect(command).toContain('--no-new-privs --landlock-access fs ');
    expect(command).toContain('--seccomp-filter /w/filter -- ffmpeg -i a b');
    const writable = command.match(/path-beneath:\S*write-file\S*/gu);
    expect(writable?.map((rule) => rule.split(':').at(-1))).toEqual(['/w', '/dev/null']);
    // Neither a link out of the folder nor anything of other programs.
    expect(command).not.toMatch(/make-sym|\/proc|:\/ /u);
  });

  it('could do all of this without the lock', async () => {
    expect(await converters.leaks(signal)).toEqual([
      'read the settings of the worker',
      'write outside its folder',
      'lay a trap in its folder',
      'take all of the memory',
      'reach the network',
    ]);
  });
});

describe('the filter for questions to the kernel', () => {
  /** Answers as the kernel would: classic BPF, as far as our filter uses it. */
  function ask(filter: Buffer, number: number, processor: number): number {
    for (let at = 0, word = 0; ; at += 8) {
      const [code, value] = [filter.readUInt16LE(at), filter.readUInt32LE(at + 4)];
      if (code === 0x06) return value;
      if (code === 0x20) word = value === 4 ? processor : number;
      else {
        const holds = code === 0x15 ? word === value : word >= value;
        at += 8 * filter.readUInt8(at + (holds ? 2 : 3));
      }
    }
  }
  const [ALLOWED, FORBIDDEN, KILLED] = [0x7fff0000, 0x00050001, 0x80000000];
  const X64 = 0xc000003e;
  const ARM64 = 0xc00000b7;

  it.each<[Processor, number, readonly number[], readonly number[]]>([
    // open, read, write and the like stay possible.
    ['x64', X64, [41, 42, 101, 310, 311, 425], [0, 1, 2, 40, 43, 56, 257, 424, 426]],
    ['arm64', ARM64, [117, 198, 203, 270, 271, 425], [56, 63, 64, 116, 199, 220, 424, 426]],
  ])('refuses connections on %s, and nothing that a program needs', (name, own, no, yes) => {
    const filter = filterFor(name);
    for (const number of no) expect(ask(filter, number, own), String(number)).toBe(FORBIDDEN);
    for (const number of yes) expect(ask(filter, number, own), String(number)).toBe(ALLOWED);
    expect(ask(filter, 0x40000000 + 41, own)).toBe(FORBIDDEN);
    expect(ask(filter, 1, name === 'x64' ? ARM64 : X64)).toBe(KILLED);
  });

  it('is there for the processors of servers', () => {
    expect(['x64', 'arm64', 'riscv64'].map(isProcessor)).toEqual([true, true, false]);
  });
});
