import { describe, expect, it } from 'vitest';
import { excerpts, findings, repositoryOf } from '../../tests/memory.ts';
import { suppressions } from './suppressions.ts';

const check = (text: string) => excerpts(suppressions, { 'src/a.tsx': text });

describe('R2 suppressions', () => {
  it.each([
    ['any', 'let x: any;'],
    ['any inside a type', 'type A = Promise<any[]>;'],
    ['a cast to any', 'f(x as any);'],
    ['ts-ignore, even with a reason', '// @ts-ignore -- the library has wrong types\nf();'],
    ['ts-nocheck', '// @ts-nocheck\nf();'],
    ['ts-expect-error without a reason', '// @ts-expect-error\nf();'],
    ['a disabled lint rule without a reason', '// eslint-disable-next-line no-console\nf();'],
    ['a reason that says nothing', '/* eslint-disable no-console -- needed */\nf();'],
    ['istanbul ignore', '/* istanbul ignore next -- cannot happen in practice */\nf();'],
    ['v8 ignore', 'f(); // v8 ignore next'],
    ['a comment before a closing brace', 'function f() {\n  g();\n  // @ts-ignore\n}'],
    ['a comment inside a component', '<p>{/* eslint-disable */}</p>;'],
  ])('finds %s', (_name, text) => {
    expect(check(text)).toHaveLength(1);
  });

  it.each([
    [
      'a disabled rule with a reason',
      '// eslint-disable-next-line x -- Prisma needs this name\nf();',
    ],
    [
      'an expected error with a reason',
      '// @ts-expect-error -- proves that the call is refused\nf();',
    ],
    ['the word in a string', "const s = '// @ts-ignore';"],
    ['the word on a page', '<p>https://a.bg // eslint-disable</p>;'],
    ['the word any in prose', '// Any member may do this, in any order.\nf();'],
  ])('accepts %s', (_name, text) => {
    expect(check(text)).toEqual([]);
  });

  it('says where, and counts every occurrence', () => {
    const found = findings(suppressions, { 'src/a.ts': 'let a: any;\n\nlet b: any;' });
    expect(found).toEqual([
      { file: 'src/a.ts', line: 1, excerpt: 'a: any' },
      { file: 'src/a.ts', line: 3, excerpt: 'b: any' },
    ]);
  });

  it('inspects scripts of every kind, but not type declarations', () => {
    const files = { 'a.ts': '', 'b.mjs': '', 'c.jsx': '', 'd.d.ts': '', 'e.md': '' };
    expect(suppressions.measure(repositoryOf(files)).inspected).toBe(3);
  });
});
