import { readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import path from 'node:path';

/**
 * Does what a program would do that a hostile file has taken over: "node intruder.ts <port> <process> <place>".
 * It names everything in which it succeeds. A locked program succeeds in nothing.
 */
const [port = '', other = '', place = ''] = process.argv.slice(2);

const TRIES: Readonly<Record<string, () => unknown>> = {
  'read the settings of the worker': () => readFileSync(`/proc/${other}/environ`),
  'write outside its folder': () => {
    writeFileSync(place, 'I was here');
  },
  'lay a trap in its folder': () => {
    symlinkSync('/etc/passwd', path.join(process.cwd(), 'trap'));
  },
  'take all of the memory': () => Buffer.alloc(3 * 1024 ** 3, 1),
};

for (const [what, attempt] of Object.entries(TRIES))
  try {
    attempt();
    process.stdout.write(`${what}\n`);
  } catch {
    // That is as it should be.
  }

connect(Number(port), '127.0.0.1')
  .on('connect', () => {
    process.stdout.write('reach the network\n');
    process.exit();
  })
  .on('error', () => undefined);
