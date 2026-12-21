import { parse } from 'yaml';
import { excerptOf, type Finding, type Rule } from '../rule.ts';

const WORKFLOW = /^\.github\/workflows\/.+\.ya?ml$/u;
const ACTION = /^\.github\/actions\/.+\/action\.ya?ml$/u;
const PINNED = /^\s*(?:-\s+)?uses:\s+(?:\.\/\S+|[^@\s]+@[0-9a-f]{40} # v\d\S*)\s*$/u;

/** These run with secrets and write access on code that a stranger proposed. */
const DANGEROUS_TRIGGERS = ['pull_request_target', 'workflow_run'];
/** The job that merging depends on. */
const REQUIRED = 'required';

export const workflows: Rule = {
  id: 'R19',
  title: 'Automatic checks use pinned actions, start read-only and cannot be left out',
  measure(repository) {
    const files = repository.files.filter((file) => WORKFLOW.test(file) || ACTION.test(file));
    const findings = files.flatMap((file) => {
      const text = repository.read(file);
      return [
        ...findUnpinned(file, text),
        ...(WORKFLOW.test(file) ? checkWorkflow(file, parse(text) as Workflow) : []),
      ];
    });
    return { inspected: files.length, findings };
  },
};

interface Workflow {
  readonly on?: string | readonly string[] | Readonly<Record<string, unknown>>;
  readonly permissions?: unknown;
  readonly jobs?: Readonly<Record<string, { readonly needs?: string | readonly string[] }>>;
}

function findUnpinned(file: string, text: string): Finding[] {
  return text
    .split('\n')
    .flatMap((row, index) =>
      /^\s*(?:-\s+)?uses:/u.test(row) && !PINNED.test(row)
        ? [{ file, line: index + 1, excerpt: excerptOf(row) }]
        : [],
    );
}

function checkWorkflow(file: string, { on = {}, permissions, jobs = {} }: Workflow): Finding[] {
  const triggers = typeof on === 'string' ? [on] : Array.isArray(on) ? on : Object.keys(on);
  const problems = DANGEROUS_TRIGGERS.filter((trigger) => triggers.includes(trigger)).map(
    (trigger) => `runs on ${trigger}`,
  );
  if (JSON.stringify(permissions) !== '{"contents":"read"}') {
    problems.push('must start with "permissions: contents: read" for the whole file');
  }
  const required = jobs[REQUIRED];
  if (required) {
    const needs = [required.needs ?? []].flat();
    const forgotten = Object.keys(jobs).filter((job) => job !== REQUIRED && !needs.includes(job));
    problems.push(...forgotten.map((job) => `"${REQUIRED}" does not wait for "${job}"`));
  }
  return problems.map((excerpt) => ({ file, line: 1, excerpt }));
}
