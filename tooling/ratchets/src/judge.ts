import type { Baseline, Exemption } from './baseline.ts';
import type { Finding, Measurement } from './rule.ts';

/** An expired exemption is announced first, so that it does not stop unrelated work at once. */
const GRACE_DAYS = 14;
const DAY = 86_400_000;

export interface Verdict {
  readonly count: number;
  readonly problems: readonly string[];
  /** Worth knowing, but not a reason to stop. */
  readonly notices: readonly string[];
}

export function judge(
  { inspected, findings }: Measurement,
  baseline: Baseline,
  before: Baseline | undefined,
  today: Date,
): Verdict {
  const problems: string[] = [];
  const notices: string[] = [];

  if (baseline.pending && inspected > 0) {
    problems.push(`found ${inspected} to inspect, so "pending" must be removed.`);
  }
  if (!baseline.pending && inspected === 0) {
    problems.push('found nothing to inspect, so it proves nothing.');
  }
  if (before && baseline.allowed > before.allowed) {
    problems.push(`allowed count rose from ${before.allowed} to ${baseline.allowed}.`);
  }

  const { remaining, unused } = exempt(findings, baseline.exemptions);
  for (const { file, excerpt } of unused) {
    problems.push(`exemption for ${file} matches nothing and must be removed: ${excerpt}`);
  }
  for (const { file, expires } of baseline.exemptions) {
    const overdue = Math.floor((today.getTime() - Date.parse(expires)) / DAY);
    if (overdue > GRACE_DAYS) problems.push(`exemption for ${file} expired on ${expires}.`);
    else if (overdue > 0) {
      notices.push(
        `exemption for ${file} expired on ${expires}. Fix it within ${GRACE_DAYS} days.`,
      );
    }
  }

  const count = remaining.length;
  if (count > baseline.allowed) {
    problems.push(`${count} found, ${baseline.allowed} allowed:`);
    problems.push(...remaining.map((found) => `  ${found.file}:${found.line}  ${found.excerpt}`));
  }
  if (count < baseline.allowed) {
    notices.push(`only ${count} left, so "allowed" can fall from ${baseline.allowed}.`);
  }
  return { count, problems, notices };
}

/** Each exemption covers one finding, never a whole file. */
function exempt(findings: readonly Finding[], exemptions: readonly Exemption[]) {
  const unused = [...exemptions];
  const remaining = findings.filter((finding) => {
    const match = unused.findIndex(
      ({ file, excerpt }) => file === finding.file && excerpt === finding.excerpt,
    );
    if (match === -1) return true;
    unused.splice(match, 1);
    return false;
  });
  return { remaining, unused };
}
