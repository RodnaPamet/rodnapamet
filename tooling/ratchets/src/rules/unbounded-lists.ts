import type { Repository } from '@rodnapamet/repository';
import ts from 'typescript';
import type { Finding, Rule } from '../rule.ts';
import { findingAt, isScript, isTest, parse, walk } from '../syntax.ts';

const QUERIES = /^(?:packages\/(?:db|core)|apps\/[^/]+)\/(?:src|app)\//u;
/** A list in the Prisma schema: "children Person[]". */
const LIST = /^\s+(\w+)\s+([A-Z]\w*)\[\]/gmu;
const MODEL = /^model\s+(\w+)/gmu;
/** Reads that return one row whatever the size of the table. */
const ONE_ROW =
  /\b(?:count|sum|min|max|avg|bool_or|bool_and)\s*\(|\bexists\s*\(|\bset_config\s*\(/iu;

export const unboundedLists: Rule = {
  id: 'R12',
  title: 'Every list read from the database has a limit',
  measure(repository) {
    const files = repository.files.filter(
      (file) =>
        QUERIES.test(file) && isScript(file) && !isTest(file) && !file.includes('/generated/'),
    );
    const relations = listRelations(repository);
    let inspected = 0;
    const findings = files.flatMap((file): Finding[] => {
      const source = parse(repository, file);
      const found: Finding[] = [];
      walk(source, (node) => {
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
          if (isListQuery(node.expression)) {
            inspected += 1;
            if (!hasLimit(node.arguments[0])) found.push(findingAt(source, node));
          }
        }
        // include: { children: ... } reads a whole list as well.
        if (ts.isPropertyAssignment(node) && ['include', 'select'].includes(nameOf(node))) {
          // "_count: { select: { children: ... } }" reads one number.
          const { parent } = node.parent;
          if (ts.isPropertyAssignment(parent) && nameOf(parent) === '_count') return;
          for (const nested of propertiesOf(node.initializer)) {
            if (!relations.has(nameOf(nested))) continue;
            inspected += 1;
            if (!ts.isPropertyAssignment(nested) || !hasLimit(nested.initializer)) {
              found.push(findingAt(source, nested));
            }
          }
        }
        if (ts.isTaggedTemplateExpression(node) && isRawQuery(node.tag)) {
          inspected += 1;
          const sql = node.template.getText(source);
          const unlimited = /\bselect\b/iu.test(sql) && !/\blimit\b/iu.test(sql);
          if (unlimited && !ONE_ROW.test(sql)) found.push(findingAt(source, node));
        }
      });
      return found;
    });
    return { inspected, findings };
  },
};

/** Lists of rows. A column that holds a list, like "years Int[]", is one value of one row, and has no "take". */
function listRelations(repository: Repository): ReadonlySet<string> {
  const files = repository.files.filter((file) => file.endsWith('.prisma'));
  const schema = files.map((file) => repository.read(file)).join('\n');
  const models = new Set([...schema.matchAll(MODEL)].map(([, name]) => name));
  const lists = [...schema.matchAll(LIST)].filter(([, , type]) => models.has(type));
  return new Set(lists.map(([, name = '']) => name));
}

/** Map.groupBy() and Object.groupBy() of JavaScript put in order what is at hand already. */
function isListQuery({ name, expression }: ts.PropertyAccessExpression): boolean {
  if (name.text === 'findMany') return true;
  const isOfJavaScript = ts.isIdentifier(expression) && ['Map', 'Object'].includes(expression.text);
  return name.text === 'groupBy' && !isOfJavaScript;
}

/** Anything but a written "take" counts as missing: a limit nobody can see is no limit. */
function hasLimit(options: ts.Node | undefined): boolean {
  return propertiesOf(options).some((property) => nameOf(property) === 'take');
}

function propertiesOf(node: ts.Node | undefined): readonly ts.ObjectLiteralElementLike[] {
  return node && ts.isObjectLiteralExpression(node) ? node.properties : [];
}

function nameOf({ name }: ts.ObjectLiteralElementLike): string {
  return name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : '';
}

function isRawQuery(tag: ts.Expression): boolean {
  return ts.isPropertyAccessExpression(tag) && tag.name.text === '$queryRaw';
}
