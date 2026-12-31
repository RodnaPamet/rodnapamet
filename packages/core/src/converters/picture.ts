import path from 'node:path';
import { copiesOf, MOST_POINTS } from '@rodnapamet/domain';
import sharp from 'sharp';
import { TOO_LARGE } from './run.ts';

/**
 * A program of its own, because it opens files of strangers: "node picture.ts <picture> <folder>". It writes the
 * copies into the folder and says how large the picture is. Colours become those of every screen, and nothing
 * that the file tells beside its picture comes along: no place, no device, no name.
 */
const [picture = '', folder = ''] = process.argv.slice(2);
const options = {
  limitInputPixels: MOST_POINTS,
  sequentialRead: true,
  failOn: 'truncated',
} as const;

// Reads no more than the beginning, so it can be asked about a picture of any size.
const { autoOrient } = await sharp(picture, { ...options, limitInputPixels: false }).metadata();
if (autoOrient.width * autoOrient.height > MOST_POINTS) process.exit(TOO_LARGE);

for (const { name, width, height } of copiesOf(autoOrient))
  await sharp(picture, options)
    .autoOrient()
    .resize(width, height, { fit: 'fill' })
    .webp({ quality: 80 })
    .toFile(path.join(folder, `${name}.webp`));

process.stdout.write(`${autoOrient.width} ${autoOrient.height}`);
