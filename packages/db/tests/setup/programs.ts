import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { vi } from 'vitest';

/**
 * Puts a program in the place of a real one that not every computer has, until `vi.unstubAllEnvs()`. Says with
 * which words it was started, and what it was told through the settings around it whose names begin with `told`.
 */
export function pretend(name: string, script: string, told = '') {
  const folder = mkdtempSync(path.join(tmpdir(), 'pretended-'));
  const noted = path.join(folder, 'noted');
  const around = path.join(folder, 'around');
  writeFileSync(noted, '');
  const file = path.join(folder, name);
  writeFileSync(
    file,
    `#!/usr/bin/env bash\necho "$*" >> "${noted}"\nenv | grep "^${told}" > "${around}"\n${script}\n`,
  );
  chmodSync(file, 0o755);
  vi.stubEnv('PATH', `${folder}:${process.env['PATH'] ?? ''}`);
  return {
    folder,
    started: () => readFileSync(noted, 'utf8').split('\n').slice(0, -1),
    around: () =>
      Object.fromEntries(
        readFileSync(around, 'utf8')
          .split('\n')
          .slice(0, -1)
          .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
      ),
  };
}
