import { excerptOf, lineAt, type Finding, type Rule } from '../rule.ts';

const MIGRATION = /\/migrations\/[^/]+\/migration\.sql$/u;

/** Changes that lose data or break the release that is still running while the new one starts. */
const DESTRUCTIVE = [
  /\bDROP\s+(?:TABLE|COLUMN|TYPE|SCHEMA|MATERIALIZED\s+VIEW)\b/iu,
  /\bRENAME\b/iu,
  /\bALTER\s+(?:COLUMN\s+)?\S+\s+(?:SET\s+DATA\s+)?TYPE\b/iu,
  /\bSET\s+NOT\s+NULL\b/iu,
  // Not "BEFORE TRUNCATE", which is how a trigger says what it watches for.
  /(?<!\b(?:BEFORE|AFTER|OR)\s+)\bTRUNCATE\b/iu,
  // Not what a trigger clears away together with the row that changes. No migration can run that by itself.
  /\bDELETE\s+FROM\b(?!\s+\S+\s+WHERE\s+\S+\s*=\s*(?:NEW|OLD)\.)/iu,
  /\bADD\s+(?:COLUMN\s+)?(?!CONSTRAINT\b)[^,]*\bNOT\s+NULL\b(?![^,]*\bDEFAULT\b)/iu,
];

/** The note that makes one statement acceptable: "-- Unused since 1.4.0: reason". */
const NOTE = /--\s*Unused since \d+\.\d+\.\d+: \S.{9,}/u;

export const destructiveMigrations: Rule = {
  id: 'R17',
  title: 'Migrations only add, or name the release since which nothing uses the old part',
  measure(repository) {
    const files = repository.files.filter((file) => MIGRATION.test(file));
    const findings = files.flatMap((file) =>
      statementsOf(repository.read(file)).flatMap(({ code, comments, line }): Finding[] =>
        DESTRUCTIVE.some((pattern) => pattern.test(code)) && !NOTE.test(comments)
          ? [{ file, line, excerpt: excerptOf(code) }]
          : [],
      ),
    );
    return { inspected: files.length, findings };
  },
};

interface Statement {
  readonly code: string;
  readonly comments: string;
  readonly line: number;
}

/** Comments, texts in quotes, function bodies between dollar signs, or the end of a statement. */
const TOKEN = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|(\$\w*\$)[\s\S]*?\1|;/gu;

function statementsOf(sql: string): Statement[] {
  const statements: Statement[] = [];
  let [code, comments, start, from] = ['', '', 0, 0];
  const finish = (end: number) => {
    const first = sql.slice(start, end).search(/\S/u);
    if (code.trim() !== '') {
      statements.push({ code: code.trim(), comments, line: lineAt(sql, start + first) });
    }
    [code, comments, start] = ['', '', end];
  };
  for (const { 0: token, index } of sql.matchAll(TOKEN)) {
    code += sql.slice(from, index);
    from = index + token.length;
    if (token === ';') finish(from);
    else if (token.startsWith('--') || token.startsWith('/*')) comments += `${token}\n`;
    else code += token;
  }
  code += sql.slice(from);
  finish(sql.length);
  return statements;
}
