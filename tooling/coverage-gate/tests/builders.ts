import type { FileCoverageData } from 'istanbul-lib-coverage';
import type { Floors, GateConfig, Scope } from '../src/config.ts';

const at = (line: number) => ({ start: { line, column: 0 }, end: { line, column: 10 } });

/** A report entry with one statement per line and two-way branches on the given lines. */
export function fileCoverage(
  path: string,
  { branches = [], lines = [1] }: { branches?: [line: number, hits: number[]][]; lines?: number[] },
): FileCoverageData {
  return {
    path,
    statementMap: Object.fromEntries(lines.map((_hits, i) => [String(i), at(i + 1)])),
    s: Object.fromEntries(lines.map((hits, i) => [String(i), hits])),
    fnMap: {},
    f: {},
    branchMap: Object.fromEntries(
      branches.map(([line, hits], i) => [
        String(i),
        { loc: at(line), type: 'if', locations: hits.map(() => at(line)), line },
      ]),
    ),
    b: Object.fromEntries(branches.map(([, hits], i) => [String(i), hits])),
  };
}

export const floors = (value: number): Floors => ({
  branches: value,
  functions: value,
  lines: value,
  statements: value,
});

export const scope = (path: string, extra: Partial<Scope> = {}): Scope => ({
  path,
  workspace: 'packages/demo',
  floors: floors(85),
  ...extra,
});

export const config = (...scopes: Scope[]): GateConfig => ({ scopes, exclusions: [] });
