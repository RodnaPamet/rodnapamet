import path from 'node:path';
import {
  findAdvisories,
  findExpiredExemptions,
  proveThatHolesAreFound,
  type Audit,
} from './findings.ts';
import { keepIssues } from './issues.ts';

export interface WatchOptions {
  readonly root: string;
  readonly audit: Audit;
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly now: Date;
  readonly print: (line: string) => void;
}

/** Looks for problems that came by themselves. Returns the exit code: 1 if one waited too long. */
export async function watch(options: WatchOptions): Promise<0 | 1> {
  const { root, audit, environment, now, print } = options;
  await proveThatHolesAreFound(audit);
  const findings = [
    ...(await findAdvisories(root, audit)),
    ...(await findExpiredExemptions(path.join(root, 'tooling/ratchets/baselines'), now)),
  ];
  for (const { title } of findings) print(title);
  print(`${findings.length} known problems.`);

  // Only the nightly run on GitHub has all three, and only it writes issues.
  const { GITHUB_API_URL: api, GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token } = environment;
  if (!api || !repository || !token) return 0;
  const overdue = await keepIssues({ api, repository, token }, findings, now);
  for (const line of overdue) print(line);
  return overdue.length > 0 ? 1 : 0;
}
