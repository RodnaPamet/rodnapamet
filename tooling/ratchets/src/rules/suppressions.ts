import ts from 'typescript';
import { excerptOf, lineAt, type Finding, type Rule } from '../rule.ts';
import { commentsOf, findingAt, isScript, parse, walk } from '../syntax.ts';

/** Never acceptable: these hide a problem instead of explaining it. */
const FORBIDDEN =
  /@ts-(?:ignore|nocheck)\b|\b(?:istanbul|c8|v8|node:coverage)\s+(?:ignore|disable)\b/u;

/** Acceptable with a reason after " -- ", for example "eslint-disable-next-line x -- why". */
const NEEDS_REASON = /@ts-expect-error\b|\beslint-disable|\bStryker disable\b/u;
const REASON = /\s--\s+\S.{14,}/su;

export const suppressions: Rule = {
  id: 'R2',
  title: 'No "any" and no silenced check without a written reason',
  measure(repository) {
    const files = repository.files.filter(isScript);
    const findings = files.flatMap((file): Finding[] => {
      const source = parse(repository, file);
      const found: Finding[] = [];
      walk(source, (node) => {
        if (node.kind === ts.SyntaxKind.AnyKeyword) found.push(findingAt(source, node.parent));
      });
      for (const { text, position } of commentsOf(source)) {
        if (FORBIDDEN.test(text) || (NEEDS_REASON.test(text) && !REASON.test(text))) {
          found.push({ file, line: lineAt(source.text, position), excerpt: excerptOf(text) });
        }
      }
      return found;
    });
    return { inspected: files.length, findings };
  },
};
