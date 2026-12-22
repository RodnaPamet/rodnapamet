import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { clothTile, GREEN, RED } from './cloth.ts';
import { edge, type Edge } from './edge.ts';
import type { Image } from './image.ts';
import { makeTextures } from './make.ts';
import { clouds, hash } from './noise.ts';
import { grain, sheet } from './parchment.ts';
import { makeSigns } from './signs.ts';
import { border, BORDER_SIZE, star, STAR_SIZE, type Pattern } from './stitches.ts';

// Drawing one takes half a second here, and ten times that while the other checks keep the computer busy.
vi.setConfig({ testTimeout: 60_000 });

function pixel({ width, pixels }: Image, x: number, y: number): number[] {
  return [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
}

function mean(image: Image): number[] {
  return [0, 1, 2, 3].map((channel) => {
    const values = image.pixels.filter((_, index) => index % 4 === channel);
    return values.reduce<number>((sum, value) => sum + value, 0) / values.length;
  });
}

/** Average difference between two columns, over all rows. */
function difference(image: Image, left: number, right: number): number {
  let sum = 0;
  for (let y = 0; y < image.height; y += 1) {
    const [a, b] = [pixel(image, left, y), pixel(image, right, y)];
    sum += a.reduce((total, value, channel) => total + Math.abs(value - (b[channel] ?? 0)), 0);
  }
  return sum / image.height;
}

/** Whether the join of two copies looks like any other place in the image. */
function expectNoSeam(image: Image): void {
  const inside = Array.from({ length: 40 }, (_, i) => difference(image, i * 4 + 9, i * 4 + 10));
  expect(difference(image, image.width - 1, 0)).toBeLessThanOrEqual(Math.max(...inside) * 1.15);
}

describe('noise', () => {
  it('is repeatable and between 0 and 1', () => {
    expect(hash(3, 4, 5)).toBe(hash(3, 4, 5));
    expect(hash(3, 4, 5)).not.toBe(hash(4, 3, 5));
    for (let i = 0; i < 500; i += 1) {
      const value = clouds(i / 500, (i * 7) / 500, 4, 5, 1);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe('cloth', () => {
  it('has the colours of the site and no seam', () => {
    const red = clothTile(RED, 240, 88);
    const green = clothTile(GREEN, 240, 94);
    for (const [image, colour] of [
      [red, [207, 36, 17]],
      [green, [24, 95, 34]],
    ] as const) {
      const average = mean(image);
      for (const [channel, value] of colour.entries()) {
        expect(Math.abs((average[channel] ?? 0) - value)).toBeLessThan(12);
      }
      expect(average[3]).toBe(255);
      expectNoSeam(image);
    }
  });
});

describe('edge', () => {
  const options: Edge = {
    cloth: RED,
    side: 'bottom',
    width: 240,
    height: 38,
    teeth: 6,
    depth: 17,
    trim: { colour: [214, 170, 48], width: 3, strength: 1 },
    shadow: 9,
  };

  it('is cloth on one side and clear on the other', () => {
    const bottom = edge(options);
    const top = edge({ ...options, side: 'top', shadow: 0 });
    for (let x = 0; x < 240; x += 1) {
      expect(pixel(bottom, x, 0)[3]).toBe(255);
      expect(pixel(bottom, x, 37)[3]).toBeLessThan(80);
      expect(pixel(top, x, 27)[3]).toBe(255);
    }
    expect(mean(top)[3]).toBeLessThan(255);
    expectNoSeam(bottom);
  });

  it('has as many teeth as asked', () => {
    const image = edge({ ...options, shadow: 0 });
    const lengths = Array.from({ length: 240 }, (_, x) =>
      Array.from({ length: 38 }, (__, y) => pixel(image, x, y)[3] ?? 0).reduce((a, b) => a + b, 0),
    );
    const middle = (Math.max(...lengths) + Math.min(...lengths)) / 2;
    const rises = lengths.filter(
      (value, x) => value > middle && (lengths.at(x - 1) ?? 0) <= middle,
    );
    expect(rises).toHaveLength(6);
  });

  it('casts a dark shadow only when asked', () => {
    const dark = (image: Image) =>
      Array.from({ length: 240 }, (_, x) => pixel(image, x, 34)).filter(
        ([red = 0, green = 0, blue = 0, opacity = 0]) => opacity > 5 && red + green + blue < 60,
      ).length;
    expect(dark(edge(options))).toBeGreaterThan(20);
    expect(dark(edge({ ...options, shadow: 0 }))).toBe(0);
  });
});

describe('parchment', () => {
  it('is darker at the corners than in the middle', () => {
    const image = sheet(80, 120);
    const light = (x: number, y: number) =>
      pixel(image, x, y)
        .slice(0, 3)
        .reduce((a, b) => a + b, 0);
    for (const [x, y] of [
      [0, 0],
      [79, 0],
      [0, 119],
      [79, 119],
    ] as const) {
      expect(light(x, y)).toBeLessThan(light(40, 60) - 150);
    }
  });

  it('has a grain without a seam', () => {
    expectNoSeam(grain(256));
  });
});

describe('stitches', () => {
  it.each([
    ['border', border, BORDER_SIZE],
    ['star', star, STAR_SIZE],
  ] as [string, Pattern, number][])('the %s is the same from every side', (_, pattern, size) => {
    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        const stitch = pattern(column, row);
        expect(pattern(row, column)).toBe(stitch);
        expect(pattern(size - 1 - column, row)).toBe(stitch);
      }
    }
  });
});

const ROOT = path.join(import.meta.dirname, '../../..');

const bytes = (file: Buffer | string) => sharp(file).raw().toBuffer();

/** Compares a picture with the file in the repository. */
async function expectStored(file: string, data: Buffer): Promise<void> {
  const [drawn, stored] = await Promise.all([bytes(data), bytes(path.join(ROOT, file))]);
  expect(stored, file).toHaveLength(drawn.length);
  const sample = drawn.filter((_, index) => index % 97 === 0);
  const same = stored.filter((_, index) => index % 97 === 0);
  const apart = sample.reduce((sum, value, i) => sum + Math.abs(value - (same.at(i) ?? 0)), 0);
  // Compression may differ a little between computers.
  expect(apart / sample.length, file).toBeLessThan(3);
}

const kilobytes = (file: string) => statSync(path.join(ROOT, file)).size / 1024;

describe('the textures in packages/ui', () => {
  const folder = 'packages/ui/assets/textures';
  const names = readdirSync(path.join(ROOT, folder));

  it('are what this code draws', async () => {
    const textures = await makeTextures();
    expect(names.toSorted()).toEqual(textures.map(({ name }) => name).toSorted());
    for (const { name, data } of textures) await expectStored(`${folder}/${name}`, data);
  });

  it('stay small', () => {
    const sizes = names.map((name) => kilobytes(`${folder}/${name}`));
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(300);
  });
});

describe('the icons and the picture beside a link', () => {
  it('are what this code puts together', async () => {
    const signs = await makeSigns();
    expect(signs).toHaveLength(3);
    for (const { file, data } of signs) await expectStored(file, data);
  });

  it('stay small', () => {
    expect(kilobytes('apps/web/app/icon.png')).toBeLessThan(10);
    expect(kilobytes('apps/web/app/apple-icon.png')).toBeLessThan(30);
    // Viber and WhatsApp leave out larger ones.
    expect(kilobytes('apps/web/src/shell/share.jpg')).toBeLessThan(300);
  });
});
