import { execFileSync } from 'node:child_process';

/** Runs one git command and returns what it prints. Throws when the command fails. */
export type Git = (...args: string[]) => string;

export function openGit(directory: string): Git {
  return (...args) =>
    execFileSync('git', args, {
      cwd: directory,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      stdio: 'pipe',
    });
}

/**
 * The commit a change is measured against: where the branch left `baseRef`, or the previous commit
 * when the branch is already merged. Fails instead of guessing, so a rule cannot pass by comparing
 * the code with itself.
 */
export function findBase(git: Git, baseRef: string): string {
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('this clone has only part of the history. Fetch the full history first.');
  }
  let base: string;
  try {
    base = git('merge-base', baseRef, 'HEAD').trim();
  } catch {
    throw new Error(`no merge base with ${baseRef}. Fetch that branch first.`);
  }
  const [head, parent] = git('rev-list', '--parents', '--max-count=1', 'HEAD').trim().split(' ');
  const merged = base === head && git('status', '--porcelain').trim() === '';
  return merged && parent !== undefined ? parent : base;
}

/** The text of a file at a commit, or undefined when the commit does not have it. */
export function readAt(git: Git, commit: string, file: string): string | undefined {
  const exists = git('ls-tree', '--name-only', '--full-tree', commit, file).trim() !== '';
  return exists ? git('show', `${commit}:${file}`) : undefined;
}

/** Files under the directory that git tracks or would add, by path from the repository root. */
export function listFiles(git: Git): string[] {
  return git('ls-files', '--cached', '--others', '--exclude-standard', '--full-name', '-z')
    .split('\0')
    .filter((file) => file !== '');
}
