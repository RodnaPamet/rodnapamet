import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openRepository } from './files.ts';
import { findBase, openGit, readAt, type Git } from './git.ts';

let root: string;
let git: Git;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'repository-'));
  git = openGit(root);
  git('init', '--quiet', '--initial-branch=main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  commit('first');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Writes the file, commits it and returns the commit. */
function commit(text: string, file = 'a.txt'): string {
  writeFileSync(path.join(root, file), text);
  git('add', '-A');
  git('commit', '--quiet', '--message', text);
  return git('rev-parse', 'HEAD').trim();
}

describe('findBase', () => {
  it('returns where the branch left main', () => {
    const start = commit('second');
    git('switch', '--quiet', '--create', 'work');
    commit('third');
    commit('fourth');
    expect(findBase(git, 'main')).toBe(start);
  });

  it('returns the previous commit once the work is merged', () => {
    const previous = git('rev-parse', 'HEAD').trim();
    commit('second');
    expect(findBase(git, 'main')).toBe(previous);
  });

  it('compares uncommitted work on main with its last commit', () => {
    const last = commit('second');
    writeFileSync(path.join(root, 'a.txt'), 'draft');
    expect(findBase(git, 'main')).toBe(last);
  });

  it('accepts the very first commit', () => {
    expect(findBase(git, 'main')).toBe(git('rev-parse', 'HEAD').trim());
  });

  it('refuses a branch it cannot see', () => {
    expect(() => findBase(git, 'origin/main')).toThrow('no merge base with origin/main');
  });

  it('refuses a clone with part of the history', () => {
    commit('second');
    git('clone', '--quiet', '--depth=1', `file://${root}`, 'clone');
    expect(() => findBase(openGit(path.join(root, 'clone')), 'main')).toThrow('full history');
  });
});

describe('readAt', () => {
  it('reads a file as it was', () => {
    const start = git('rev-parse', 'HEAD').trim();
    commit('second');
    expect(readAt(git, start, 'a.txt')).toBe('first');
  });

  it('returns nothing for a file the commit does not have', () => {
    expect(readAt(git, 'HEAD', 'b.txt')).toBeUndefined();
  });
});

describe('openRepository', () => {
  it('lists tracked and new files, not ignored or deleted ones', () => {
    commit('*.log', '.gitignore');
    commit('gone', 'gone.txt');
    rmSync(path.join(root, 'gone.txt'));
    writeFileSync(path.join(root, 'новъ файлъ.txt'), 'new');
    writeFileSync(path.join(root, 'debug.log'), 'ignored');
    const repository = openRepository(root);
    expect(repository.files.toSorted()).toEqual(['.gitignore', 'a.txt', 'новъ файлъ.txt']);
    expect(repository.read('новъ файлъ.txt')).toBe('new');
  });

  it('limits itself to a folder but keeps full paths', () => {
    mkdirSync(path.join(root, 'inner'));
    commit('inner', 'inner/b.txt');
    expect(openRepository(root, path.join(root, 'inner')).files).toEqual(['inner/b.txt']);
  });
});
