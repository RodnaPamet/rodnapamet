import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { findBase, openGit, readAt, type Git } from '@rodnapamet/repository';
import type { CoverageMapData } from 'istanbul-lib-coverage';
import { loweredFloors, METRICS, parseConfig, type GateConfig } from './config.ts';
import { changedLines } from './diff.ts';
import { evaluate, type GateResult } from './evaluate.ts';
import { fingerprint, readSources, type Sources } from './sources.ts';

const FLOORS_FILE = 'coverage-floors.json';

export interface GateOptions {
  readonly root: string;
  /** Branch that work is merged into, for example "origin/main". */
  readonly baseRef: string;
  readonly print: (line: string) => void;
}

/** Runs the whole gate and returns the process exit code. */
export function runGate({ root, baseRef, print }: GateOptions): 0 | 1 {
  try {
    const git = openGit(root);
    const config = parseConfig(readFileSync(path.join(root, FLOORS_FILE), 'utf8'));
    const base = findBase(git, baseRef);
    const sources = readSources(root);
    const result = evaluate({
      config,
      sources,
      reports: readReports(root, config, sources),
      changed: readChange(git, base, sources),
    });
    const problems = [...result.problems, ...compareFloors(git, base, config)];
    report(result, problems, print);
    return problems.length > 0 ? 1 : 0;
  } catch (error) {
    print(`Coverage gate could not run: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

function readReports(
  root: string,
  config: GateConfig,
  sources: Sources,
): Map<string, CoverageMapData> {
  const active = config.scopes.filter((scope) => !scope.pending).map((scope) => scope.workspace);
  return new Map(
    [...new Set(active)].map((workspace) => {
      const directory = path.join(root, workspace, 'coverage');
      const file = path.join(directory, 'coverage-final.json');
      if (!existsSync(file)) throw new Error(`${workspace} has no coverage report. Run its tests.`);
      const stamp = readFileSync(path.join(directory, 'sources.sha256'), 'utf8').trim();
      if (stamp !== fingerprint(workspace, sources)) {
        throw new Error(
          `${workspace}: the report was made from different code. Run its tests again.`,
        );
      }
      return [
        workspace,
        relativize(root, JSON.parse(readFileSync(file, 'utf8')) as CoverageMapData),
      ];
    }),
  );
}

function relativize(root: string, report: CoverageMapData): CoverageMapData {
  return Object.fromEntries(
    Object.values(report).map((entry) => {
      const file = path.relative(root, entry.path).split(path.sep).join('/');
      return [file, { ...entry, path: file }];
    }),
  );
}

function readChange(git: Git, base: string, sources: Sources) {
  const changed = changedLines(git('diff', '--unified=0', '--no-color', '--no-ext-diff', base));
  for (const file of git('ls-files', '--others', '--exclude-standard').split('\n')) {
    const text = sources.get(file);
    if (text) changed.set(file, new Set(text.split('\n').map((_line, index) => index + 1)));
  }
  return changed;
}

function compareFloors(git: Git, base: string, now: GateConfig): string[] {
  const before = readAt(git, base, FLOORS_FILE);
  return before === undefined ? [] : loweredFloors(parseConfig(before), now);
}

function report(
  result: GateResult,
  problems: readonly string[],
  print: GateOptions['print'],
): void {
  print(`${'scope'.padEnd(38)}files  ${METRICS.map((metric) => metric.padEnd(16)).join('')}`);
  for (const row of result.rows) {
    const { actual, floors } = row;
    const cells = METRICS.map((metric) =>
      (actual ? `${actual[metric]} (${floors[metric]})` : 'pending').padEnd(16),
    );
    print(`${row.path.padEnd(38)}${String(row.files).padEnd(7)}${cells.join('')}`);
  }
  const { files, branches, lines } = result.changed;
  print(
    `changed code: ${files} files, ${branches.covered}/${branches.total} branches, ` +
      `${lines.covered}/${lines.total} lines`,
  );
  for (const { file, uncovered } of result.weakest) print(`  ${uncovered} uncovered  ${file}`);
  print(problems.length > 0 ? `\nFAILED\n- ${problems.join('\n- ')}` : '\nCoverage gate passed.');
}
