import { createReadStream } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  copiesOf,
  fileKindOf,
  LARGEST_COPY,
  LONGEST_RECORDING,
  MOST_PAGES,
  MOST_POINTS,
  numbersOf,
  waveOf,
  type Extent,
  type MutedMoment,
} from '@rodnapamet/domain';
import { inFolder } from '../folder.ts';
import type { Converted, Converters, Faulty } from './index.ts';
import { leaksOf } from './lock.ts';
import { runner, type End, type Run, type Task } from './run.ts';
import { READABLE, SAMPLES } from './samples.ts';

type Asked = Parameters<Converters['convert']>[0];
type Whole = Parameters<Converters['pagesOf']>[0];

/** What all of our programs can do, before anybody tries them out. */
interface Ours extends Pick<Converters, 'convert' | 'pagesOf'> {
  readonly read: (asked: Whole) => Promise<Said>;
}

/**
 * The programs on this computer: "sharp" for pictures, "heif-convert" for those of iPhones, those of "poppler" for
 * the pages of a PDF, "ffmpeg" for sound, and "tesseract" for what is written on a page.
 */
export const localConverters = (how: { readonly isLocked: boolean }): Converters =>
  convertersWith(runner(how));

export function convertersWith(run: Run): Converters {
  const convert = (asked: Asked): Promise<Converted> => {
    const kind = fileKindOf(asked.type);
    if (kind === 'picture') return draw(asked, run);
    if (kind === 'sound') return play(asked, run);
    return drawPage(asked, run);
  };
  const pagesOf: Converters['pagesOf'] = (asked) => count(asked, run);
  const ours = { convert, pagesOf, read: (asked: Whole) => readPage(asked, run) };
  return {
    convert: async (asked) => {
      const made = await convert(asked);
      // If our programs do not work, every file looks broken, and nobody shall lose one because of that.
      if ('fault' in made) await tryOut(ours, asked);
      return made;
    },
    pagesOf: async (asked) => {
      const counted = await pagesOf(asked);
      if ('fault' in counted) await tryOut(ours, asked);
      return counted;
    },
    read: async (asked) => {
      const { end, said } = await readPage(asked, run);
      if (end === 'done') return said;
      // One page that takes too long is one page without a text. But the next ones shall not all be.
      await tryOut(ours, asked);
      return '';
    },
    leaks: async (signal) => {
      await inFolder((folder) => tryOut(ours, { folder, signal }));
      return leaksOf(run, signal);
    },
  };
}

/** Converts a picture, a page and a recording of ours, and reads two words. It fails if any of that does not work. */
async function tryOut(
  { convert, pagesOf, read }: Ours,
  { folder, signal }: Pick<Asked, 'folder' | 'signal'>,
): Promise<void> {
  const withSample = async <Found>(
    bytes: Uint8Array,
    work: (task: Whole) => Promise<Found>,
  ): Promise<Found> => {
    const place = await mkdtemp(path.join(folder, 'sample-'));
    const file = path.join(place, 'sample');
    await writeFile(file, bytes);
    const found = await work({ path: file, folder: place, signal });
    await rm(place, { recursive: true });
    return found;
  };
  for (const { type, bytes } of SAMPLES) {
    const made = await withSample(bytes, async (task) => {
      const counted = fileKindOf(type) === 'pdf' ? await pagesOf(task) : undefined;
      return counted && 'fault' in counted ? counted : convert({ ...task, type });
    });
    if ('fault' in made) throw new Error(`Our own ${type} cannot be converted: ${made.fault}.`);
  }
  const { said } = await withSample(READABLE.bytes, read);
  if (said.trim() !== READABLE.says) throw new Error('Our own two words cannot be read.');
}

const FAULTS: Readonly<Record<Exclude<End, 'done'>, 'broken' | 'too_large'>> = {
  failed: 'broken',
  'too large': 'too_large',
  stopped: 'too_large',
};

const PICTURE_SECONDS = 180;

async function draw(asked: Asked, run: Run): Promise<Converted> {
  const { path: file, type, folder, signal } = asked;
  if (type !== 'image/heic' && type !== 'image/heif') return copyPicture(asked, run);
  const picture = path.join(folder, 'picture.png');
  const args = ['--quiet', '--png-compression-level', '1', file, picture];
  const seconds = PICTURE_SECONDS;
  const end = await run({ program: 'heif-convert', args, file, folder, signal, seconds });
  return end === 'done' ? copyPicture({ ...asked, path: picture }, run) : { fault: FAULTS[end] };
}

async function copyPicture(
  { path: picture, folder, signal, hidden = [] }: Omit<Asked, 'type'>,
  run: Run,
): Promise<Converted> {
  const task = { file: picture, folder, signal, seconds: PICTURE_SECONDS };
  const drawer = path.join(import.meta.dirname, 'picture.ts');
  const { end, said } = await listen(run, {
    ...{
      ...task,
      program: process.execPath,
      args: [drawer, picture, folder, numbersOf(hidden).join()],
    },
  });
  if (end !== 'done') return { fault: FAULTS[end] };
  const measures = extentFrom(said);
  if (!measures) return { fault: 'broken' };
  const copies = copiesOf(measures).map(
    ({ name }) => ({ name, type: 'image/webp', path: path.join(folder, `${name}.webp`) }) as const,
  );
  return { copies, measures };
}

/** A large page that is all one picture needs some seconds. Whatever needs minutes was made to need them. */
const PAGE_SECONDS = 180;

/** How many pages there are. The titles of the file come first, and may say what they like. */
async function count(
  { path: file, folder, signal }: Whole,
  run: Run,
): Promise<{ readonly pages: number } | Faulty> {
  const { end, said } = await listen(run, {
    ...{ program: 'pdfinfo', args: [file], file, folder, signal, seconds: PAGE_SECONDS },
  });
  // It does not open for two reasons, and says only to people which one it was.
  if (end === 'failed' && (await isLocked(file))) return { fault: 'locked' };
  if (end !== 'done') return { fault: FAULTS[end] };
  const pages = Number([...said.matchAll(/^Pages: +([1-9]\d{0,8})$/gmu)].at(-1)?.[1]);
  if (!pages) return { fault: 'broken' };
  return pages > MOST_PAGES ? { fault: 'too_large' } : { pages };
}

/** A page of a newspaper that is full of small print has some 30,000 signs, of two bytes each. */
const MOST_READ = 512 * 1024;

/** With the letters of Bulgarian only: with others beside them it takes one for another. docs/adr/0046. */
const readPage = ({ path: file, folder, signal }: Whole, run: Run): Promise<Said> => {
  const args = [file, 'stdout', '-l', 'bul', '--psm', '3'];
  const task = { program: 'tesseract', args, file, folder, signal, seconds: PAGE_SECONDS };
  return listen(run, task, MOST_READ);
};

const LOCK = Buffer.from('/Encrypt');

/** Whether a PDF says that it is encrypted. It has to say so where everybody can read it. */
async function isLocked(file: string): Promise<boolean> {
  let rest: Uint8Array = Buffer.alloc(0);
  for await (const piece of createReadStream(file) as AsyncIterable<Buffer>) {
    const bytes = Buffer.concat([rest, piece]);
    if (bytes.includes(LOCK)) return true;
    rest = bytes.subarray(-LOCK.length);
  }
  return false;
}

/** Draws a page as large as the largest copy, whatever its size on paper is. Then it is a picture as any other. */
async function drawPage(
  { path: file, folder, signal, page = 1 }: Asked,
  run: Run,
): Promise<Converted> {
  const picture = path.join(folder, 'page');
  const only = ['-f', String(page), '-l', String(page), '-singlefile', '-cropbox'];
  const args = [...only, '-scale-to', String(LARGEST_COPY), '-tiff', '-tiffcompression', 'none'];
  const end = await run({
    ...{ program: 'pdftoppm', args: [...args, file, picture], file, folder, signal },
    seconds: PAGE_SECONDS,
  });
  if (end !== 'done') return { fault: FAULTS[end] };
  return copyPicture({ folder, signal, path: `${picture}.tif` }, run);
}

/** The program had a file of a stranger in its hands, so we do not take its word for anything. */
function extentFrom(said: string): Extent | undefined {
  const [, width, height] = /^([1-9]\d{0,8}) ([1-9]\d{0,8})$/u.exec(said)?.map(Number) ?? [];
  if (!width || !height || width * height > MOST_POINTS) return undefined;
  return { width, height };
}

/** So many samples a second are enough to see how loud a recording is. */
const WAVE_RATE = 8000;
const WAVE_STEP = WAVE_RATE / 50;

/** A slow server needs a minute for an hour. */
const SOUND_SECONDS = 30 * 60;

/**
 * How much earlier a muted moment begins, in seconds. The program mutes whole pieces of a recording, and one that has
 * begun before the moment reaches into it. Some files have pieces of a second and more, so we cut them into smaller
 * ones first: 1,024 samples last for an eighth of a second at the most.
 */
const EARLIER = 0.25;
const PIECE = 1024;

/** Makes a recording silent from some moments to others, whatever becomes of it afterwards. */
function silence(muted: readonly MutedMoment[]): readonly string[] {
  if (muted.length === 0) return [];
  const times = muted.map(
    ({ from, to }) => `between(t,${String(Math.max(0, from - EARLIER))},${String(to)})`,
  );
  const pieces = `asetnsamples=n=${String(PIECE)}:p=0`;
  return ['-af', `${pieces},volume=volume=0:enable='${times.join('+')}'`];
}

async function play(
  { path: file, folder, signal, muted = [] }: Asked,
  run: Run,
): Promise<Converted> {
  const quiet = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  // Without the list a file could be a table of contents that leads to other files.
  const only = ['-format_whitelist', 'aac,amr,flac,matroska,webm,mov,mp4,mp3,ogg,wav'];
  const probe = [
    ...quiet.slice(0, 3),
    ...only,
    '-show_entries',
    'stream=codec_type:stream_disposition=attached_pic',
  ];
  const { end: seen, said } = await listen(run, {
    ...{
      program: 'ffprobe',
      args: [...probe, '-of', 'csv=p=0', file],
      file,
      folder,
      signal,
      seconds: 60,
    },
  });
  if (seen !== 'done') return { fault: FAULTS[seen] };
  const parts = said.split('\n');
  // The picture of an album in it is no film.
  if (parts.includes('video,0')) return { fault: 'film' };
  if (!parts.some((part) => part.startsWith('audio,'))) return { fault: 'broken' };

  const wave = waveOf(WAVE_STEP);
  const ears = samplesTo(wave.add);
  const sound = path.join(folder, 'sound.m4a');
  // Both of what we make are silent there, also the picture of how loud it is.
  const first = ['-map', '0:a:0', ...silence(muted)];
  // One hour more than we take, so that we see that there is more.
  const end = await run({
    ...{ program: 'ffmpeg', file, folder, signal, seconds: SOUND_SECONDS, onOutput: ears },
    args: [
      ...[...quiet, ...only, '-t', String(LONGEST_RECORDING + 3600), '-i', file],
      ...[...first, '-map_metadata', '-1', '-map_chapters', '-1', '-ac', '2', '-c:a', 'aac'],
      ...['-b:a', '96k', '-movflags', '+faststart', '-fflags', '+bitexact', sound],
      ...[...first, '-ac', '1', '-ar', String(WAVE_RATE), '-f', 's16le', 'pipe:1'],
    ],
  });
  if (end !== 'done') return { fault: FAULTS[end] };
  const seconds = Math.round(wave.length() / WAVE_RATE);
  if (wave.length() === 0) return { fault: 'broken' };
  if (seconds > LONGEST_RECORDING) return { fault: 'too_large' };
  return {
    copies: [{ name: 'sound', type: 'audio/mp4', path: sound }],
    measures: { seconds, wave: wave.draw() },
  };
}

/** Hands on samples of 16 bits. A piece may end in the middle of one. */
function samplesTo(add: (samples: Int16Array) => void): (piece: Buffer) => void {
  let rest: Uint8Array = Buffer.alloc(0);
  return (piece) => {
    const bytes = Buffer.concat([rest, piece]);
    const whole = Math.floor(bytes.length / 2);
    // Every processor for which there is Node keeps the lower half first, as "s16le" does.
    add(new Int16Array(Uint8Array.from(bytes.subarray(0, whole * 2)).buffer));
    rest = bytes.subarray(whole * 2);
  };
}

/** A few lines at the most. Whoever says more is not one of our programs any more. */
const MOST_SAID = 64 * 1024;

interface Said {
  readonly end: End;
  readonly said: string;
}

async function listen(run: Run, task: Omit<Task, 'onOutput'>, most = MOST_SAID): Promise<Said> {
  const pieces: Buffer[] = [];
  let size = 0;
  const end = await run({
    ...task,
    onOutput: (piece) => {
      size += piece.length;
      if (size <= most) pieces.push(piece);
    },
  });
  return { end: size > most ? 'failed' : end, said: Buffer.concat(pieces).toString() };
}
