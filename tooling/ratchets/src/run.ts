import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { findBase, openGit, openRepository, readAt, type Git } from '@rodnapamet/repository';
import { parseBaseline, type Baseline } from './baseline.ts';
import { judge } from './judge.ts';
import type { Rule } from './rule.ts';

const BASELINES = 'tooling/ratchets/baselines';

export interface RatchetOptions {
  readonly root: string;
  /** Branch that work is merged into, for example "origin/main". */
  readonly baseRef: string;
  readonly rules: readonly Rule[];
  readonly today: Date;
  readonly print: (line: string) => void;
}

/** Measures every rule, prints one line for each, and returns the process exit code. */
export function runRatchets({ root, baseRef, rules, today, print }: RatchetOptions): 0 | 1 {
  const git = openGit(root);
  let base: string;
  try {
    base = findBase(git, baseRef);
  } catch (error) {
    print(`Ratchets could not run: ${String(error)}`);
    return 1;
  }
  const repository = openRepository(root);
  const results = rules.map((rule) => {
    try {
      const { now, before } = readBaselines(root, git, base, rule);
      const measurement = rule.measure(repository, (file) => readAt(git, base, file));
      const { count, problems, notices } = judge(measurement, now, before, today);
      const state = problems.length > 0 ? 'FAIL' : now.pending ? 'wait' : 'ok';
      print(
        `${rule.id.padEnd(4)}${state.padEnd(6)}${count}/${now.allowed} of ` +
          `${measurement.inspected} inspected  ${rule.title}`,
      );
      for (const line of [...problems, ...notices]) print(`          ${line}`);
      return problems.length === 0;
    } catch (error) {
      print(`${rule.id.padEnd(4)}FAIL  could not be measured: ${String(error)}`);
      return false;
    }
  });
  const removed = git('ls-tree', '-r', '--name-only', base, `${BASELINES}/`)
    .split('\n')
    .filter((file) => file && !rules.some(({ id }) => file === `${BASELINES}/${id}.json`));
  for (const file of removed) print(`FAIL  ${file} has no rule any more. Rules are not removed.`);
  return results.every(Boolean) && removed.length === 0 ? 0 : 1;
}

function readBaselines(
  root: string,
  git: Git,
  base: string,
  rule: Rule,
): { now: Baseline; before: Baseline | undefined } {
  const file = `${BASELINES}/${rule.id}.json`;
  if (!existsSync(path.join(root, file))) throw new Error(`${file} is missing.`);
  const old = readAt(git, base, file);
  return {
    now: parseBaseline(readFileSync(path.join(root, file), 'utf8')),
    before: old === undefined ? undefined : parseBaseline(old),
  };
}
