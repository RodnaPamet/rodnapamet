import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** The scripts that bring us to a server. */
export const SCRIPTS = path.join(import.meta.dirname, '../../../deploy');

/** A folder in which other companies' programs are pretended, so that nothing leaves this computer. */
export function pretendedPrograms() {
  const folder = mkdtempSync(path.join(tmpdir(), 'deploy-'));
  const noted = path.join(folder, 'noted');

  return {
    folder,

    /** Writes a program that notes how it was started, and then does what `script` says. */
    pretend(name: string, script = '') {
      const file = path.join(folder, name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(
        file,
        `#!/usr/bin/env bash\necho "${path.basename(name)} $*" >> "$NOTED"\n${script}\n`,
      );
      chmodSync(file, 0o755);
    },

    /** Starts one of our scripts among them. Meanwhile this process can answer it. */
    async start(script: string, words: string[], settings: NodeJS.ProcessEnv = {}, input = '') {
      writeFileSync(noted, '');
      const program = spawn(path.join(SCRIPTS, script), words, {
        env: {
          ...process.env,
          PATH: `${folder}:${process.env['PATH'] ?? ''}`,
          NOTED: noted,
          XDG_CACHE_HOME: folder,
          ...settings,
        },
      });
      let output = '';
      let complaint = '';
      program.stdout.on('data', (part: Buffer) => (output += part.toString()));
      program.stderr.on('data', (part: Buffer) => (complaint += part.toString()));
      // A script that refuses an answer ends without reading the others, and then nobody takes them any more.
      program.stdin.on('error', () => undefined);
      program.stdin.end(input);
      const result = await new Promise<number | null>((done) => program.on('close', done));
      return {
        passed: result === 0,
        output,
        complaint,
        did: readFileSync(noted, 'utf8').trim().split('\n'),
      };
    },

    remove() {
      rmSync(folder, { recursive: true });
    },
  };
}
