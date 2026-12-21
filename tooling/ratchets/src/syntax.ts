import type { Repository } from '@rodnapamet/repository';
import ts from 'typescript';
import type { Finding } from './rule.ts';
import { excerptOf } from './rule.ts';

const SCRIPT = /\.[cm]?[jt]sx?$/u;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;

export const isScript = (file: string) => SCRIPT.test(file) && !file.endsWith('.d.ts');
export const isTest = (file: string) => TEST.test(file);

const parsed = new WeakMap<Repository, Map<string, ts.SourceFile>>();

/** Parses a file once, however many rules read it. */
export function parse(repository: Repository, file: string): ts.SourceFile {
  const cache = parsed.get(repository) ?? new Map<string, ts.SourceFile>();
  parsed.set(repository, cache);
  const known = cache.get(file);
  if (known) return known;
  const source = ts.createSourceFile(file, repository.read(file), ts.ScriptTarget.Latest, true);
  cache.set(file, source);
  return source;
}

export function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node);
  node.forEachChild((child) => {
    walk(child, visit);
  });
}

export function findingAt(source: ts.SourceFile, node: ts.Node): Finding {
  return {
    file: source.fileName,
    line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
    excerpt: excerptOf(node.getText(source)),
  };
}

export interface Comment {
  readonly text: string;
  readonly position: number;
}

/** Every real comment. Text that only looks like one, in a string or on a page, is not returned. */
export function commentsOf(source: ts.SourceFile): Comment[] {
  const found = new Map<number, string>();
  const visit = (node: ts.Node): void => {
    if (!ts.isJsxText(node)) {
      const ranges = [
        ...(ts.getLeadingCommentRanges(source.text, node.pos) ?? []),
        ...(ts.getTrailingCommentRanges(source.text, node.end) ?? []),
      ];
      for (const { pos, end } of ranges) found.set(pos, source.text.slice(pos, end));
    }
    node.getChildren(source).forEach(visit);
  };
  visit(source);
  return [...found].map(([position, text]) => ({ position, text }));
}
