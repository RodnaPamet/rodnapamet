import ts from 'typescript';
import type { Finding, Rule } from '../rule.ts';
import { findingAt, isScript, isTest, parse, walk } from '../syntax.ts';

const APP = /^apps\/[^/]+\//u;
const ROUTE = /\/route\.[jt]sx?$/u;
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

/**
 * The only two functions that make something the outside world can call. Their types ask for a
 * contract, an access rule and a rate limit, so using them is enough.
 */
const MAKES_ROUTE = 'defineRoute';
const MAKES_ACTION = 'defineAction';

export const declaredRoutes: Rule = {
  id: 'R3',
  title: 'Every address and server action declares contract, access rule and rate limit',
  measure(repository) {
    let inspected = 0;
    const findings: Finding[] = [];
    for (const file of repository.files) {
      if (!APP.test(file) || !isScript(file) || isTest(file)) continue;
      const source = parse(repository, file);
      const wanted = ROUTE.test(file)
        ? MAKES_ROUTE
        : saysUseServer(source)
          ? MAKES_ACTION
          : undefined;
      const exported = wanted ? exportsOf(source) : [];
      const checked = exported.filter(({ name }) => wanted === MAKES_ACTION || isMethod(name));
      inspected += checked.length;
      for (const { node, value } of checked) {
        if (!wanted || !isCallOf(value, wanted)) findings.push(findingAt(source, node));
      }
      // An action hidden inside a component can not be declared at all.
      walk(source, (node) => {
        if (ts.isBlock(node) && saysUseServer(node)) {
          inspected += 1;
          findings.push(findingAt(source, node));
        }
      });
    }
    return { inspected, findings };
  },
};

/** "export * from" has no names, so it counts as every name. */
const isMethod = (name: string | undefined) => name === undefined || METHODS.has(name);

function saysUseServer({ statements }: ts.SourceFile | ts.Block): boolean {
  for (const statement of statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
    if (statement.expression.text === 'use server') return true;
  }
  return false;
}

interface Exported {
  readonly name: string | undefined;
  readonly node: ts.Node;
  readonly value?: ts.Expression | undefined;
}

function exportsOf(source: ts.SourceFile): Exported[] {
  return source.statements.flatMap((statement): Exported[] => {
    if (ts.isExportAssignment(statement)) {
      return [{ name: 'default', node: statement, value: statement.expression }];
    }
    if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) return [];
      const clause = statement.exportClause;
      return clause && ts.isNamedExports(clause)
        ? clause.elements.map((node) => ({ name: node.name.text, node }))
        : [{ name: clause?.name.text, node: statement }];
    }
    if (!isExported(statement)) return [];
    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations.map((node) => ({
        // A pattern such as "{ GET }" hides its names, so it counts as every name.
        name: ts.isIdentifier(node.name) ? node.name.text : undefined,
        node,
        value: node.initializer,
      }));
    }
    if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) {
      return [{ name: statement.name?.text ?? 'default', node: statement }];
    }
    return [];
  });
}

const isExported = (node: ts.Statement) =>
  ts.canHaveModifiers(node) &&
  (ts.getModifiers(node)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword) ?? false);

const isCallOf = (value: ts.Expression | undefined, name: string) =>
  value !== undefined &&
  ts.isCallExpression(value) &&
  ts.isIdentifier(value.expression) &&
  value.expression.text === name;
