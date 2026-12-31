import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  copiesOf,
  fileKindOf,
  LONGEST_RECORDING,
  MOST_POINTS,
  numbersOf,
  waveOf,
  type Extent,
} from '@rodnapamet/domain';
import { inFolder } from '../folder.ts';
import type { Converted, Converters } from './index.ts';
import { leaksOf } from './lock.ts';
import { runner, type End, type Run, type Task } from './run.ts';
import { SAMPLES } from './samples.ts';

type Asked = Parameters<Converters['convert']>[0];

/** The programs on this computer: "sharp" for pictures, "heif-convert" for those of iPhones, "ffmpeg" for sound. */
export const localConverters = (how: { readonly isLocked: boolean }): Converters =>
  convertersWith(runner(how));

export function convertersWith(run: Run): Converters {
  const convert = (asked: Asked): Promise<Converted> => {
    const kind = fileKindOf(asked.type);
    if (kind === 'picture') return draw(asked, run);
    if (kind === 'sound') return play(asked, run);
    // The pages of a book become pictures in step 5.5.
    return Promise.resolve({ copies: [], measures: undefined });
  };
  return {
    convert: async (asked) => {
      const made = await convert(asked);
      // If our programs do not work, every file looks broken, and nobody shall lose one because of that.
      if ('fault' in made) await tryOut(convert, asked);
      return made;
    },
    leaks: async (signal) => {
      await inFolder((folder) => tryOut(convert, { folder, signal }));
      return leaksOf(run, signal);
    },
  };
}

/** Converts one picture and one recording of ours. It fails if anything about that does not work. */
async function tryOut(
  convert: Converters['convert'],
  { folder, signal }: Pick<Asked, 'folder' | 'signal'>,
): Promise<void> {
  for (const { type, bytes } of SAMPLES) {
    const place = await mkdtemp(path.join(folder, 'sample-'));
    const file = path.join(place, 'sample');
    await writeFile(file, bytes);
    const made = await convert({ path: file, type, folder: place, signal });
    if ('fault' in made) throw new Error(`Our own ${type} cannot be converted: ${made.fault}.`);
    await rm(place, { recursive: true });
  }
}

const FAULTS: Readonly<Record<Exclude<End, 'done'>, 'broken' | 'too_large'>> = {
  failed: 'broken',
  'too large': 'too_large',
  stopped: 'too_large',
};

const PICTURE_SECONDS = 180;

async function draw(
  { path: file, type, folder, signal, hidden = [] }: Asked,
  run: Run,
): Promise<Converted> {
  const task = { file, folder, signal, seconds: PICTURE_SECONDS };
  const isFromIphone = type === 'image/heic' || type === 'image/heif';
  const picture = isFromIphone ? path.join(folder, 'picture.png') : file;
  if (isFromIphone) {
    const args = ['--quiet', '--png-compression-level', '1', file, picture];
    const end = await run({ ...task, program: 'heif-convert', args });
    if (end !== 'done') return { fault: FAULTS[end] };
  }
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

async function play({ path: file, folder, signal }: Asked, run: Run): Promise<Converted> {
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
  const first = ['-map', '0:a:0'];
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

async function listen(run: Run, task: Omit<Task, 'onOutput'>): Promise<{ end: End; said: string }> {
  const pieces: Buffer[] = [];
  let size = 0;
  const end = await run({
    ...task,
    onOutput: (piece) => {
      size += piece.length;
      if (size <= MOST_SAID) pieces.push(piece);
    },
  });
  return { end: size > MOST_SAID ? 'failed' : end, said: Buffer.concat(pieces).toString() };
}
