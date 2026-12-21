import ts from 'typescript';
import type { Finding, Rule } from '../rule.ts';
import { findingAt, isTest, parse, walk } from '../syntax.ts';

const RUNNERS = new Set(['it', 'test', 'describe', 'suite', 'bench']);
const SWITCHES = new Set(['skip', 'only', 'todo', 'fixme', 'skipIf', 'runIf', 'fails', 'fail']);
const JASMINE = new Set(['xit', 'xtest', 'xdescribe', 'fit', 'fdescribe']);

export const skippedTests: Rule = {
  id: 'R16',
  title: 'No skipped, focused or unfinished tests',
  measure(repository) {
    const files = repository.files.filter(isTest);
    const findings = files.flatMap((file): Finding[] => {
      const source = parse(repository, file);
      const found: Finding[] = [];
      walk(source, (node) => {
        if (isSwitch(node) || isJasmineSwitch(node)) found.push(findingAt(source, node.parent));
      });
      return found;
    });
    return { inspected: files.length, findings };
  },
};

/** Matches it.skip, describe.concurrent.only, test.describe.skip and the like. */
function isSwitch(node: ts.Node): boolean {
  if (!ts.isPropertyAccessExpression(node) || !SWITCHES.has(node.name.text)) return false;
  let start: ts.Expression = node.expression;
  while (ts.isPropertyAccessExpression(start)) start = start.expression;
  return ts.isIdentifier(start) && RUNNERS.has(start.text);
}

function isJasmineSwitch(node: ts.Node): boolean {
  return (
    ts.isIdentifier(node) &&
    JASMINE.has(node.text) &&
    ts.isCallExpression(node.parent) &&
    node.parent.expression === node
  );
}
