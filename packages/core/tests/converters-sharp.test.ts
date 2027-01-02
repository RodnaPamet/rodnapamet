import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sharp from '../src/converters/sharp.ts';

let folder: string;

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'kinds-'));
});

// It holds for everything that runs in the same program.
afterAll(async () => {
  sharp.unblock({ operation: ['VipsForeignLoad'] });
  await rm(folder, { recursive: true });
});

describe('our program for pictures', () => {
  const plain = () => sharp({ create: { width: 8, height: 6, channels: 3, background: '#a33' } });
  const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6"/>');
  /** Writes a picture under a name that says nothing about its kind. */
  const written = async (content: Buffer) => {
    const file = path.join(folder, 'picture');
    await writeFile(file, content);
    return file;
  };

  it.each(['jpeg', 'png', 'webp', 'tiff'] as const)('opens a %s', async (format) => {
    const file = await written(await plain().toFormat(format).toBuffer());
    expect(await sharp(file).metadata()).toMatchObject({ format, width: 8, height: 6 });
  });

  it.each(['gif', 'avif'] as const)('opens no %s, which we do not take', async (format) => {
    const file = await written(await plain().toFormat(format).toBuffer());
    await expect(sharp(file).metadata()).rejects.toThrow('unsupported image format');
  });

  it('opens no drawing from the disk, which could name other files, but those of our own', async () => {
    await expect(sharp(await written(SVG)).metadata()).rejects.toThrow('unsupported image format');
    expect(await sharp(SVG).metadata()).toMatchObject({ format: 'svg', width: 8 });
  });
});
