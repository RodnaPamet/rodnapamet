import sharp from 'sharp';

/** Pixels in rows from the top left, 4 bytes each: red, green, blue, opacity. */
export interface Image {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
}

export type Pixel = readonly [red: number, green: number, blue: number, opacity: number];

export function draw(
  width: number,
  height: number,
  colour: (x: number, y: number) => Pixel,
): Image {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) pixels.set(colour(x, y), (y * width + x) * 4);
  }
  return { width, height, pixels };
}

export function toWebp(
  { width, height, pixels }: Image,
  quality: number,
  alphaQuality = 90,
): Promise<Buffer> {
  return sharp(pixels, { raw: { width, height, channels: 4 } })
    .webp({ quality, alphaQuality, effort: 6, smartSubsample: true })
    .toBuffer();
}
