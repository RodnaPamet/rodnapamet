import path from 'node:path';
import sharp, { type Sharp } from 'sharp';

const ROOT = path.join(import.meta.dirname, '../../..');
const asset = (name: string) => path.join(ROOT, 'packages/ui/assets', name);

/** The size that Facebook, Viber and the others ask for. */
const [WIDTH, HEIGHT] = [1200, 630];
/** How much of the cloth is seen above and below the paper. */
const CLOTH = 92;

export interface Sign {
  /** Where it belongs, from the root of the repository. */
  readonly file: string;
  readonly data: Buffer;
}

/** What stands for the site elsewhere: its icons, and the picture beside a link to it. */
export async function makeSigns(): Promise<Sign[]> {
  const mark = sharp(asset('brand/mark-large.webp'));
  return [
    { file: 'apps/web/app/icon.png', data: await mark.clone().resize(96).png(SMALL).toBuffer() },
    { file: 'apps/web/app/apple-icon.png', data: await appleIcon(mark) },
    { file: 'apps/web/src/shell/share.jpg', data: await sharePicture() },
  ];
}

const SMALL = { palette: true, effort: 10 } as const;

/** Phones by Apple show no transparency and round the corners themselves. */
async function appleIcon(mark: Sharp): Promise<Buffer> {
  const paper = sharp(asset('textures/paper-sheet.webp')).resize(180, 180, { fit: 'fill' });
  const input = await mark.clone().resize(156).png().toBuffer();
  return paper.composite([{ input }]).png(SMALL).toBuffer();
}

/** The logo on paper between the red and the green cloth, like the pages themselves. */
async function sharePicture(): Promise<Buffer> {
  const paper = await sharp(asset('textures/paper-sheet.webp'))
    .resize(WIDTH, HEIGHT, { fit: 'fill' })
    .toBuffer();
  // The logo has a wide empty border.
  const logo = await sharp(asset('brand/logo.webp')).trim().resize({ height: 330 }).toBuffer();
  const strip = (name: string) =>
    sharp(asset(`textures/${name}.webp`))
      .extract({ left: 0, top: 0, width: 1080, height: CLOTH })
      .toBuffer();
  const bottom = HEIGHT - CLOTH;
  return sharp(paper)
    .composite([
      { input: asset('textures/paper-grain.webp'), tile: true },
      { input: logo, gravity: 'centre' },
      ...across(await strip('red-cloth'), 0),
      ...across(asset('textures/red-bottom.webp'), CLOTH),
      ...across(asset('textures/green-top.webp'), bottom - 28),
      ...across(await strip('green-cloth'), bottom),
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

/** One strip is a little too short for the picture, so a second one goes on. */
const across = (input: Buffer | string, top: number) =>
  [0, 1080].map((left) => ({ input, top, left }));
