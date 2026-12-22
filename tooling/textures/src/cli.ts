import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { makeTextures } from './make.ts';
import { makeSigns } from './signs.ts';

/** Writes the pictures that code draws. Run it after changing how one is drawn. */
const root = path.join(import.meta.dirname, '../../..');

function write(file: string, data: Buffer): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), data);
  console.log(`${file.padEnd(50)}${(data.length / 1024).toFixed(1)} KB`);
}

for (const { name, data } of await makeTextures()) {
  write(`packages/ui/assets/textures/${name}`, data);
}
// The signs are put together from the textures, so they come second.
for (const { file, data } of await makeSigns()) write(file, data);
