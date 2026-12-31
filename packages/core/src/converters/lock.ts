import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { inFolder } from '../folder.ts';
import type { Run } from './run.ts';

/** What a program that a hostile file has taken over could do here, in words. Nothing, if the lock holds. */
export const leaksOf = (run: Run, signal: AbortSignal): Promise<readonly string[]> =>
  inFolder(async (folder) => {
    const server = createServer().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const outside = `${folder}-outside`;
    const said: Buffer[] = [];
    const { port } = server.address() as AddressInfo;
    const end = await run({
      ...{ program: process.execPath, file: '/dev/null', folder, signal, seconds: 30 },
      args: [
        ...[path.join(import.meta.dirname, 'intruder.ts'), String(port)],
        ...[String(process.pid), outside],
      ],
      onOutput: (piece) => said.push(piece),
    }).finally(() => server.close());
    await rm(outside, { force: true });
    if (end !== 'done') throw new Error('Nobody could try whether the converters are locked in.');
    return Buffer.concat(said).toString().split('\n').filter(Boolean);
  });
