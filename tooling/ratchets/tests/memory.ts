import type { Repository } from '@rodnapamet/repository';
import type { Finding, Rule } from '../src/rule.ts';

/** A repository that exists only in the test. */
export function repositoryOf(files: Record<string, string>): Repository {
  return {
    files: Object.keys(files),
    read: (file) => {
      const text = files[file];
      if (text === undefined) throw new Error(`no such file: ${file}`);
      return text;
    },
  };
}

export function findings(rule: Rule, files: Record<string, string>): readonly Finding[] {
  return rule.measure(repositoryOf(files)).findings;
}

export const excerpts = (rule: Rule, files: Record<string, string>) =>
  findings(rule, files).map(({ excerpt }) => excerpt);
