import ts from 'typescript';
import type { Finding, Rule } from '../rule.ts';
import { findingAt, isScript, isTest, parse, walk } from '../syntax.ts';

/** Places that can show text to a visitor. The domain holds alphabets and name lists as data. */
const SHOWS_TEXT = /^(?:apps\/[^/]+|packages\/(?:ui|core|contracts))\/(?:src|app)\//u;
const SPOKEN_ATTRIBUTES = new Set([
  'alt',
  'aria-description',
  'aria-label',
  'aria-placeholder',
  'aria-roledescription',
  'aria-valuetext',
  'label',
  'placeholder',
  'title',
]);

export const visibleText: Rule = {
  id: 'R8',
  title: 'Visible text lives in messages, not in code',
  measure(repository) {
    const files = repository.files.filter(
      (file) => SHOWS_TEXT.test(file) && isScript(file) && !isTest(file),
    );
    const findings = files.flatMap((file): Finding[] => {
      const source = parse(repository, file);
      const found: Finding[] = [];
      walk(source, (node) => {
        const text = textOf(node);
        if (text !== undefined && isVisible(node, text)) found.push(findingAt(source, node));
      });
      return found;
    });
    return { inspected: files.length, findings };
  },
};

function textOf(node: ts.Node): string | undefined {
  if (ts.isJsxText(node) || ts.isStringLiteralLike(node)) return node.text;
  return ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)
    ? node.text
    : undefined;
}

/** Cyrillic text is always meant for people. Latin text is when it stands where people see it. */
function isVisible(node: ts.Node, text: string): boolean {
  if (/\p{Script=Cyrillic}/u.test(text)) return true;
  return /\p{L}/u.test(text) && (ts.isJsxText(node) || standsWhereSeen(node));
}

function standsWhereSeen(node: ts.Node): boolean {
  let child = node;
  while (passesOn(child.parent, child)) child = child.parent;
  const place = ts.isJsxExpression(child.parent) ? child.parent.parent : child.parent;
  return ts.isJsxAttribute(place)
    ? SPOKEN_ATTRIBUTES.has(place.name.getText())
    : ts.isJsxElement(place) || ts.isJsxFragment(place);
}

const PASSES_ON = new Set([
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

/** Whether the value of the child can become the value of the parent, as in "a ? 'b' : 'c'". */
function passesOn(parent: ts.Node, child: ts.Node): boolean {
  if (ts.isConditionalExpression(parent)) return parent.condition !== child;
  if (ts.isBinaryExpression(parent)) return PASSES_ON.has(parent.operatorToken.kind);
  return (
    ts.isTemplateExpression(parent) ||
    ts.isTemplateSpan(parent) ||
    ts.isParenthesizedExpression(parent)
  );
}
