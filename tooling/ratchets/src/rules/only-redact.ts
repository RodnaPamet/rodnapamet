import ts from 'typescript';
import type { Finding, Rule } from '../rule.ts';
import { findingAt, isScript, isTest, parse, walk } from '../syntax.ts';

/** The function that decides what may be seen, and the one that lets answers accept nothing else. */
const MAY_CLAIM: readonly string[] = [
  'packages/domain/src/visibility/redact.ts',
  'packages/contracts/src/person.ts',
];

/** Folders with helpers for tests, which never answer anybody. */
const TEST_FOLDER = '/tests/';

const isShown = (name: string) => name.startsWith('Shown');

/** An answer can hold people, and "never" fits into every type. */
const carriesPeople = (name: string) => isShown(name) || name === 'Answer' || name === 'never';

export const onlyRedact: Rule = {
  id: 'R6',
  title: 'Only redact() makes data about a person that an answer accepts',
  measure(repository) {
    let inspected = 0;
    const findings: Finding[] = [];
    for (const file of repository.files) {
      if (!isScript(file) || isForTests(file) || MAY_CLAIM.includes(file)) continue;
      const source = parse(repository, file);
      walk(source, (node) => {
        const claimed = claimedBy(node);
        const isRenamed = hidesTheName(node);
        if (claimed || isRenamed) inspected += 1;
        if (isRenamed || (claimed && mentions(claimed, carriesPeople))) {
          findings.push(findingAt(source, node));
        }
      });
    }
    return { inspected, findings };
  },
};

const isForTests = (file: string) => isTest(file) || file.includes(TEST_FOLDER);

/** The type that somebody only says a value has: "x as T", "<T>x" and "x is T". */
function claimedBy(node: ts.Node): ts.TypeNode | undefined {
  return ts.isAsExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isTypePredicateNode(node)
    ? node.type
    : undefined;
}

/** Under another name the type could be claimed without anybody noticing. */
function hidesTheName(node: ts.Node): boolean {
  if (ts.isImportSpecifier(node) || ts.isExportSpecifier(node)) {
    return isShown(node.propertyName?.text ?? '') && !isShown(node.name.text);
  }
  if (ts.isTypeAliasDeclaration(node)) return !isShown(node.name.text) && renames(node.type);
  if (ts.isInterfaceDeclaration(node)) {
    const parents = node.heritageClauses?.flatMap(({ types }) => [...types]) ?? [];
    return !isShown(node.name.text) && parents.some((parent) => mentions(parent, isShown));
  }
  return false;
}

/** Not the type of a property, because an object with a person in it is not itself one. */
const renames = (type: ts.TypeNode) => !ts.isTypeLiteralNode(type) && mentions(type, isShown);

function mentions(type: ts.Node, isWanted: (name: string) => boolean): boolean {
  let isFound = false;
  walk(type, (node) => {
    const name = ts.isIdentifier(node) ? node.text : ts.tokenToString(node.kind);
    if (name !== undefined && isWanted(name)) isFound = true;
  });
  return isFound;
}
