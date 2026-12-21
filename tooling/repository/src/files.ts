import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { listFiles, openGit } from './git.ts';

/** What is on disk now, committed or not. Paths start at the repository root. */
export interface Repository {
  readonly files: readonly string[];
  readonly read: (file: string) => string;
}

export function openRepository(root: string, directory = root): Repository {
  return {
    files: listFiles(openGit(directory)).filter((file) => existsSync(path.join(root, file))),
    read: (file) => readFileSync(path.join(root, file), 'utf8'),
  };
}
