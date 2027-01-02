import path from 'node:path';
import {
  copiesOf,
  discIn,
  MOST_POINTS,
  placesFrom,
  type Disc,
  type Extent,
} from '@rodnapamet/domain';
import type { Sharp } from 'sharp';
import { TOO_LARGE } from './run.ts';
import sharp from './sharp.ts';

/**
 * A program of its own, because it opens files of strangers: "node picture.ts <picture> <folder> [<numbers>]". It
 * writes the copies into the folder and says how large the picture is. Colours become those of every screen, and
 * nothing that the file tells beside its picture comes along: no place, no device, no name. The numbers are the places
 * that no copy may show.
 */
// It knows many more kinds of pictures than we take, and some of them may name other files. So it opens from the disk
// only what we take, whatever a file says it is, and from our own hands the blots that it draws below.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({
  operation: ['JpegFile', 'PngFile', 'WebpFile', 'TiffFile', 'SvgBuffer', 'PngBuffer'].map(
    (kind) => `VipsForeignLoad${kind}`,
  ),
});

const [picture = '', folder = '', numbers = ''] = process.argv.slice(2);
const places = placesFrom(numbers.split(',').map(Number));
const options = {
  limitInputPixels: MOST_POINTS,
  sequentialRead: true,
  failOn: 'truncated',
} as const;

// Reads no more than the beginning, so it can be asked about a picture of any size.
const { autoOrient } = await sharp(picture, { ...options, limitInputPixels: false }).metadata();
if (autoOrient.width * autoOrient.height > MOST_POINTS) process.exit(TOO_LARGE);

for (const { name, width, height } of copiesOf(autoOrient)) {
  const copy = sharp(picture, options).autoOrient().resize(width, height, { fit: 'fill' });
  const shown = places.length > 0 ? await cover(copy, { width, height }) : copy;
  await shown.webp({ quality: 80 }).toFile(path.join(folder, `${name}.webp`));
}

process.stdout.write(`${autoOrient.width} ${autoOrient.height}`);

/** The same picture with nine blots of colour in every hidden place. More of a face than that is not in it. */
async function cover(copy: Sharp, extent: Extent): Promise<Sharp> {
  const points = await copy.toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const raw = { ...extent, channels: points.info.channels };
  const blots: { input: Buffer; left: number; top: number }[] = [];
  for (const place of places)
    blots.push(await blotOf(sharp(points.data, { raw }), discIn(extent, place)));
  return sharp(points.data, { raw }).composite(blots);
}

async function blotOf(copy: Sharp, { centre, radius, box }: Disc) {
  const { left, top, width, height } = box;
  const colours = await copy.extract(box).resize(3, 3, { fit: 'fill' }).png().toBuffer();
  const circle = `<circle cx="${String(centre.x - left)}" cy="${String(centre.y - top)}" r="${String(radius)}"/>`;
  const shape = `<svg width="${String(width)}" height="${String(height)}">${circle}</svg>`;
  const input = await sharp(colours)
    .resize(width, height, { fit: 'fill', kernel: 'cubic' })
    .ensureAlpha()
    .composite([{ input: Buffer.from(shape), blend: 'dest-in' }])
    .png()
    .toBuffer();
  return { input, left, top };
}
