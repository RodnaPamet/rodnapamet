/** The four counters Istanbul reports. Branches come first because they are the ones that matter. */
export const METRICS = ['branches', 'functions', 'lines', 'statements'] as const;
export type Metric = (typeof METRICS)[number];
export type Floors = Record<Metric, number>;

/** Ivaylo's rule for this product: nothing may be allowed to go below this, in any scope. */
export const LOWEST_FLOOR = 85;

export interface Scope {
  /** Path prefix from the repository root, ending in "/". The longest matching prefix wins. */
  readonly path: string;
  /** The workspace whose own test runner measures this scope. */
  readonly workspace: string;
  readonly floors: Floors;
  /** Roadmap step that will create the first file here. Not allowed once files exist. */
  readonly pending?: string;
}

/** Code that no test runner can execute, or that we did not write. Everything else is measured. */
export const EXCLUSION_KINDS = ['generated', 'webgl-shell'] as const;

export interface Exclusion {
  readonly path: string;
  readonly kind: (typeof EXCLUSION_KINDS)[number];
  readonly reason: string;
}

export interface GateConfig {
  readonly scopes: readonly Scope[];
  readonly exclusions: readonly Exclusion[];
}

export function parseConfig(json: string): GateConfig {
  const raw = JSON.parse(json) as { scopes?: unknown; exclusions?: unknown };
  if (!Array.isArray(raw.scopes) || raw.scopes.length === 0) {
    throw new Error('coverage-floors.json has no scopes, so it would gate nothing.');
  }
  const scopes = raw.scopes.map(parseScope);
  for (const scope of scopes) refuseSofterInside(scope, scopes);
  return {
    scopes,
    exclusions: Array.isArray(raw.exclusions) ? raw.exclusions.map(parseExclusion) : [],
  };
}

function parseScope(value: unknown): Scope {
  const { path, workspace, floors, pending } = value as Partial<Scope>;
  if (!path?.endsWith('/')) throw new Error(`Scope path must end in "/": ${String(path)}`);
  if (!workspace || !path.startsWith(`${workspace}/`)) {
    throw new Error(`Scope ${path} must name the workspace it lies in.`);
  }
  return { path, workspace, floors: parseFloors(path, floors), ...(pending ? { pending } : {}) };
}

function parseFloors(path: string, floors: Partial<Floors> = {}): Floors {
  const read = (metric: Metric): number => {
    const floor = floors[metric];
    if (typeof floor !== 'number' || floor > 100) {
      throw new Error(`Scope ${path} needs a floor from 0 to 100 for ${metric}.`);
    }
    if (floor < LOWEST_FLOOR) {
      throw new Error(`Scope ${path}: ${metric} floor ${floor} is below ${LOWEST_FLOOR}.`);
    }
    return floor;
  };
  return {
    branches: read('branches'),
    functions: read('functions'),
    lines: read('lines'),
    statements: read('statements'),
  };
}

/** A narrower scope exists to be stricter. A softer one would lower the floor for its files. */
function refuseSofterInside(outer: Scope, scopes: readonly Scope[]): void {
  for (const inner of scopes.filter((scope) => scope.path.startsWith(outer.path))) {
    const softer = METRICS.find((metric) => inner.floors[metric] < outer.floors[metric]);
    if (softer) throw new Error(`${inner.path}: ${softer} floor is lower than in ${outer.path}.`);
  }
}

function parseExclusion(value: unknown): Exclusion {
  const { path, kind, reason } = value as Partial<Exclusion>;
  if (!path || !kind || !EXCLUSION_KINDS.includes(kind)) {
    throw new Error(`Exclusion ${String(path)} needs a kind: ${EXCLUSION_KINDS.join(', ')}.`);
  }
  if (!reason || reason.length < 20) throw new Error(`Exclusion ${path} needs a written reason.`);
  return { path, kind, reason };
}

/** The most specific scope that contains the file. */
export function scopeOf(file: string, scopes: readonly Scope[]): Scope | undefined {
  return scopes
    .filter((scope) => file.startsWith(scope.path))
    .toSorted((a, b) => b.path.length - a.path.length)[0];
}

/** Floors may only rise, and a scope may not disappear while its files remain. */
export function loweredFloors(before: GateConfig, now: GateConfig): string[] {
  return before.scopes.flatMap((old) => {
    const current = now.scopes.find((scope) => scope.path === old.path);
    if (!current) return [`${old.path}: scope was removed. Floors only rise.`];
    return METRICS.filter((metric) => current.floors[metric] < old.floors[metric]).map(
      (metric) =>
        `${old.path}: ${metric} floor fell from ${old.floors[metric]} to ${current.floors[metric]}.`,
    );
  });
}
