import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const DAY = 24 * 60 * 60 * 1000;

/** Something that became wrong without anybody changing the code. */
export interface Finding {
  /** Stays the same from night to night, so that one finding gets one issue. */
  readonly key: string;
  readonly title: string;
  readonly text: string;
}

/** Answers with what "pnpm audit --json" prints in this folder. */
export type Audit = (folder: string) => Promise<string>;

interface Advisory {
  readonly github_advisory_id: string;
  readonly module_name: string;
  readonly severity: string;
  readonly vulnerable_versions: string;
  readonly recommendation: string;
  readonly findings: readonly { readonly paths: readonly string[] }[];
}

/** pnpm ends with 1 when it found something, and says so in its answer when it could not look. */
export const pnpmAudit: Audit = (folder) =>
  new Promise((resolve) => {
    execFile('pnpm', ['audit', '--json'], { cwd: folder, maxBuffer: 2 ** 26 }, (_, stdout) => {
      resolve(stdout);
    });
  });

/** Packages in the lock file of this folder that have become known as insecure. */
export async function findAdvisories(folder: string, audit: Audit): Promise<Finding[]> {
  const answer = await audit(folder);
  let advisories: Record<string, Advisory> | undefined;
  try {
    ({ advisories } = JSON.parse(answer) as { advisories?: typeof advisories });
  } catch {
    // Ends in the same message as an answer without advisories.
  }
  if (!advisories) throw new Error(`pnpm audit could not look: ${answer.slice(0, 500)}`);
  // One advisory can come back several times, once for each range of versions.
  const byId = new Map(Object.values(advisories).map((one) => [one.github_advisory_id, one]));
  return [...byId.values()].map(describe);
}

function describe(advisory: Advisory): Finding {
  const { github_advisory_id: key, module_name: name, severity } = advisory;
  const paths = advisory.findings.flatMap((finding) => finding.paths);
  return {
    key,
    title: `${name} has a known security hole (${severity}, ${key})`,
    text: [
      `Versions \`${advisory.vulnerable_versions}\` of \`${name}\` are affected.`,
      `${advisory.recommendation}. Details: https://github.com/advisories/${key}`,
      '',
      'It comes here through:',
      ...paths.slice(0, 5).map((chain) => `- \`${chain}\``),
    ].join('\n'),
  };
}

/** Plants a fault every night: a package whose holes have been known for years. */
export async function proveThatHolesAreFound(audit: Audit): Promise<void> {
  const folder = await mkdtemp(path.join(tmpdir(), 'planted-'));
  try {
    const manifest = { private: true, dependencies: { minimist: '0.0.8' } };
    await writeFile(path.join(folder, 'package.json'), JSON.stringify(manifest));
    await writeFile(path.join(folder, 'pnpm-lock.yaml'), LOCK);
    const found = await findAdvisories(folder, audit);
    if (found.length === 0) throw new Error('Nobody noticed a package with known holes.');
  } finally {
    await rm(folder, { recursive: true });
  }
}

const LOCK = `lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      minimist: { specifier: 0.0.8, version: 0.0.8 }
packages:
  minimist@0.0.8:
    resolution: { integrity: sha512-miQKw5Hv4NS1Psg2517mV4e4dYNaO3++hjAvLOAzKqZ61rH8NS1SK+vbfBWZ5PY/Me/bEWhUwqMghEW5Fb9T7Q== }
snapshots:
  minimist@0.0.8: {}
`;

/** Exceptions from the repository's own rules whose agreed end has passed. */
export async function findExpiredExemptions(folder: string, now: Date): Promise<Finding[]> {
  const files = (await readdir(folder)).filter((file) => file.endsWith('.json'));
  const findings = files.map(async (name) => {
    const rule = path.basename(name, '.json');
    const { exemptions = [] } = JSON.parse(await readFile(path.join(folder, name), 'utf8')) as {
      exemptions?: { file: string; reason: string; expires: string }[];
    };
    return exemptions
      .filter(({ expires }) => Date.parse(expires) + DAY < now.getTime())
      .map(({ file, reason, expires }) => ({
        key: `${rule} ${file} ${expires}`,
        title: `An exception from ${rule} has ended: ${file}`,
        text: `It ended on ${expires}. The reason for it was: ${reason}`,
      }));
  });
  return (await Promise.all(findings)).flat();
}
