import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { openRepository } from '@rodnapamet/repository';

export type Sources = ReadonlyMap<string, string>;

/** Code that must be measured: everything under a workspace's src, plus the web app's routes. */
export function isSource(file: string): boolean {
  return (
    /^(?:apps|packages|tooling)\/[^/]+\/(?:src|app)\/.+\.tsx?$/u.test(file) &&
    !/\.test\.tsx?$|\.d\.ts$/u.test(file)
  );
}

/** Reads source files on disk, tracked or new, by path from the repository root. */
export function readSources(root: string, directory = root): Sources {
  const { files, read } = openRepository(root, directory);
  return new Map(files.filter(isSource).map((file) => [file, read(file)]));
}

/** Identifies the exact code a report was made from, so an old report cannot pass for a new one. */
export function fingerprint(workspace: string, sources: Sources): string {
  const hash = createHash('sha256');
  for (const [file, text] of [...sources].toSorted(([a], [b]) => (a < b ? -1 : 1))) {
    if (file.startsWith(`${workspace}/`)) hash.update(`${file}\0${text}\0`);
  }
  return hash.digest('hex');
}

/** Records which code a workspace's report was made from. Runs right after its tests. */
export function stampWorkspace(root: string, directory: string): void {
  const workspace = path.relative(root, directory).split(path.sep).join('/');
  const stamp = fingerprint(workspace, readSources(root, directory));
  writeFileSync(path.join(directory, 'coverage', 'sources.sha256'), stamp);
}
