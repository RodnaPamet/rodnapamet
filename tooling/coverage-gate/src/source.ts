import ts from 'typescript';

const LOGICAL = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);

export interface SourceFacts {
  /** False for files that contain only types, or only re-exports. */
  readonly executable: boolean;
  /** Has a condition that Istanbul counts as a branch. */
  readonly conditional: boolean;
}

/**
 * Reads a file independently of the coverage tool, to catch a report that claims there was nothing
 * to measure. That is how an untested file can look perfectly covered.
 */
export function inspectSource(file: string, text: string): SourceFacts {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    false,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  return {
    executable: source.statements.some(isExecutable),
    conditional: contains(source, isCondition),
  };
}

function isExecutable(statement: ts.Statement): boolean {
  return !(
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isImportDeclaration(statement) ||
    ts.isExportDeclaration(statement) ||
    ts.isEmptyStatement(statement) ||
    isDeclared(statement)
  );
}

/** "declare const a: number;" tells the compiler something and leaves nothing to run. */
const isDeclared = (statement: ts.Statement) =>
  ts.canHaveModifiers(statement) &&
  ts.getModifiers(statement)?.some(({ kind }) => kind === ts.SyntaxKind.DeclareKeyword) === true;

function isCondition(node: ts.Node): boolean {
  return (
    ts.isIfStatement(node) ||
    ts.isConditionalExpression(node) ||
    ts.isCaseClause(node) ||
    (ts.isBinaryExpression(node) && LOGICAL.has(node.operatorToken.kind))
  );
}

function contains(node: ts.Node, test: (node: ts.Node) => boolean): boolean {
  return test(node) || (ts.forEachChild(node, (child) => contains(child, test)) ?? false);
}
