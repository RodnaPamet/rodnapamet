import libCoverage, { type CoverageMapData, type FileCoverageData } from 'istanbul-lib-coverage';
import {
  METRICS,
  scopeOf,
  type Exclusion,
  type Floors,
  type GateConfig,
  type Scope,
} from './config.ts';
import { inspectSource } from './source.ts';

/** Below this many changed branches or lines, a percentage is unfair to small fixes. */
const SMALL_CHANGE = 20;
const SMALL_CHANGE_MAY_MISS = 2;
const CHANGED_CODE_FLOOR = 85;
const WEBGL_SHELL_MAX_LINES = 60;

export interface GateInput {
  readonly config: GateConfig;
  /** Every source file on disk, by path from the repository root. Tests are left out. */
  readonly sources: ReadonlyMap<string, string>;
  /** Each workspace's own report, with paths from the repository root. */
  readonly reports: ReadonlyMap<string, CoverageMapData>;
  readonly changed: ReadonlyMap<string, ReadonlySet<number>>;
}

export interface ScopeRow {
  readonly path: string;
  readonly files: number;
  readonly actual: Floors | undefined;
  readonly floors: Floors;
}

export interface GateResult {
  readonly rows: readonly ScopeRow[];
  readonly changed: { readonly files: number; readonly branches: Tally; readonly lines: Tally };
  /** Files with the most uncovered branches, to show where a test would help most. */
  readonly weakest: readonly { readonly file: string; readonly uncovered: number }[];
  readonly problems: readonly string[];
}

export interface Tally {
  readonly covered: number;
  readonly total: number;
}

export function evaluate({ config, sources, reports, changed }: GateInput): GateResult {
  const problems: string[] = [];
  const excluded = new Set(config.exclusions.map((exclusion) => exclusion.path));
  for (const exclusion of config.exclusions) {
    const problem = checkExclusion(exclusion, sources.get(exclusion.path));
    if (problem) problems.push(`${exclusion.path}: ${problem}`);
  }

  const byScope = new Map<Scope, FileCoverageData[]>(config.scopes.map((scope) => [scope, []]));
  for (const [file, text] of sources) {
    if (excluded.has(file)) continue;
    const scope = scopeOf(file, config.scopes);
    if (!scope) {
      problems.push(`${file}: belongs to no scope. Add its workspace to coverage-floors.json.`);
      continue;
    }
    // Only the workspace's own runner counts: another runner's map has different branches.
    const measured = reports.get(scope.workspace)?.[file] as FileCoverageData | undefined;
    const problem = checkMeasurement(file, text, measured);
    if (problem) problems.push(problem);
    if (measured) byScope.get(scope)?.push(measured);
  }

  const rows = [...byScope].map(([scope, files]) => judgeScope(scope, files, problems));
  const measured = [...byScope.values()].flat();
  const inChange = judgeChange(measured, changed, problems);
  return { rows, changed: inChange, weakest: weakest(measured), problems };
}

function checkExclusion({ path, kind }: Exclusion, text: string | undefined): string | undefined {
  if (text === undefined) return 'excluded, but there is no such file.';
  if (kind === 'generated') {
    return path.includes('/generated/') ? undefined : 'not in a "generated" folder.';
  }
  const small = text.split('\n').length <= WEBGL_SHELL_MAX_LINES;
  return small && !inspectSource(path, text).conditional
    ? undefined
    : `a WebGL shell may have no conditions and at most ${WEBGL_SHELL_MAX_LINES} lines.`;
}

function checkMeasurement(
  file: string,
  text: string,
  measured: FileCoverageData | undefined,
): string | undefined {
  const facts = inspectSource(file, text);
  if (!measured) {
    return facts.executable ? `${file}: missing from its workspace's report.` : undefined;
  }
  if (facts.conditional && Object.keys(measured.branchMap).length === 0) {
    return `${file}: contains conditions, but its report shows no branches.`;
  }
  return undefined;
}

function judgeScope(
  scope: Scope,
  files: readonly FileCoverageData[],
  problems: string[],
): ScopeRow {
  const row = { path: scope.path, files: files.length, floors: scope.floors };
  if (scope.pending) {
    if (files.length > 0) {
      problems.push(`${scope.path}: has files, so "pending: ${scope.pending}" must be removed.`);
    }
    return { ...row, actual: undefined };
  }
  if (files.length === 0) {
    problems.push(`${scope.path}: no measured files, so its floors would gate nothing.`);
    return { ...row, actual: undefined };
  }

  const summary = libCoverage.createCoverageMap(toMap(files)).getCoverageSummary();
  if (summary.branches.total === 0) {
    problems.push(`${scope.path}: no branches at all, so its branch floor would gate nothing.`);
  }
  const actual = Object.fromEntries(
    METRICS.map((metric) => [metric, summary[metric].pct]),
  ) as Floors;
  for (const metric of METRICS) {
    if (actual[metric] < scope.floors[metric]) {
      problems.push(
        `${scope.path}: ${metric} at ${actual[metric]}%, floor is ${scope.floors[metric]}%.`,
      );
    }
  }
  return { ...row, actual };
}

function judgeChange(
  files: readonly FileCoverageData[],
  changed: GateInput['changed'],
  problems: string[],
): GateResult['changed'] {
  const touched = files.filter((file) => (changed.get(file.path)?.size ?? 0) > 0);
  const branches: boolean[] = [];
  const lines: boolean[] = [];
  for (const file of touched) {
    const isChanged = (line: number) => changed.get(file.path)?.has(line) ?? false;
    for (const [id, branch] of Object.entries(file.branchMap)) {
      if (isChanged(branch.loc.start.line)) branches.push(...(file.b[id] ?? []).map((n) => n > 0));
    }
    const lineHits = libCoverage.createFileCoverage(file).getLineCoverage();
    for (const [line, hits] of Object.entries(lineHits)) {
      if (isChanged(Number(line))) lines.push(hits > 0);
    }
  }
  const result = { files: touched.length, branches: tally(branches), lines: tally(lines) };
  for (const kind of ['branches', 'lines'] as const) {
    const { covered, total } = result[kind];
    const missed = total - covered;
    const acceptable =
      total < SMALL_CHANGE
        ? missed <= SMALL_CHANGE_MAY_MISS
        : (covered / total) * 100 >= CHANGED_CODE_FLOOR;
    if (!acceptable) {
      problems.push(`Changed code: ${missed} of ${total} ${kind} are not covered.`);
    }
  }
  return result;
}

function tally(hits: readonly boolean[]): Tally {
  return { covered: hits.filter(Boolean).length, total: hits.length };
}

function weakest(files: readonly FileCoverageData[]): GateResult['weakest'] {
  return files
    .map((file) => ({
      file: file.path,
      uncovered: Object.values(file.b)
        .flat()
        .filter((hits) => hits === 0).length,
    }))
    .filter(({ uncovered }) => uncovered > 0)
    .toSorted((a, b) => b.uncovered - a.uncovered)
    .slice(0, 10);
}

function toMap(files: readonly FileCoverageData[]): CoverageMapData {
  return Object.fromEntries(files.map((file) => [file.path, file]));
}
