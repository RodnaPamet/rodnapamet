import type { Repository } from '@rodnapamet/repository';
import type { Finding, Rule } from '../src/rule.ts';

/** A repository that exists only in the test. */
function repositoryOf(files: Record<string, string>): Repository {
  return {
    files: Object.keys(files),
    read: (file) => {
      const text = files[file];
      if (text === undefined) throw new Error(`no such file: ${file}`);
      return text;
    },
  };
}

type Files = Record<string, string>;

export const measure = (rule: Rule, files: Files, before: Files = {}) =>
  rule.measure(repositoryOf(files), (file) => before[file]);

export const findings = (rule: Rule, files: Files, before?: Files): readonly Finding[] =>
  measure(rule, files, before).findings;

export const excerpts = (rule: Rule, files: Files, before?: Files) =>
  findings(rule, files, before).map(({ excerpt }) => excerpt);
