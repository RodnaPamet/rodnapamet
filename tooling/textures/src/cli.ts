import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { makeTextures } from './make.ts';

/** Writes the textures of the design into packages/ui. Run it after changing how one is drawn. */
const folder = path.join(import.meta.dirname, '../../../packages/ui/assets/textures');
mkdirSync(folder, { recursive: true });
for (const { name, data } of await makeTextures()) {
  writeFileSync(path.join(folder, name), data);
  console.log(`${name.padEnd(20)}${(data.length / 1024).toFixed(1)} KB`);
}
