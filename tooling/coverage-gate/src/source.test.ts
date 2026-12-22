import { describe, expect, it } from 'vitest';
import { inspectSource } from './source.ts';

describe('inspectSource', () => {
  it.each([
    ['if', 'if (a) b();'],
    ['ternary', 'const x = a ? 1 : 2;'],
    ['and', 'const x = a && b;'],
    ['or', 'const x = a || b;'],
    ['nullish', 'const x = a ?? b;'],
    ['nullish assignment', 'a ??= b;'],
    ['switch', 'switch (a) { case 1: b(); }'],
    ['a condition deep inside a component', 'export const C = () => <p>{open && <b />}</p>;'],
  ])('sees the condition in %s', (_name, text) => {
    expect(inspectSource('a.tsx', text)).toEqual({ executable: true, conditional: true });
  });

  it.each([
    ['plain code', 'export const x = 1 + 2;', true],
    ['a conditional type', 'export type T<A> = A extends string ? 1 : 2;', false],
    [
      'only types and re-exports',
      "import type { A } from './a.ts'; export { b } from './b.ts'; export interface I { a: A };",
      false,
    ],
    ['a promise that something exists elsewhere', 'declare const a: unique symbol;', false],
    ['a promise beside code', 'declare const a: number; export const b = a + 1;', true],
    ['an empty file', '', false],
  ])('sees none in %s', (_name, text, executable) => {
    expect(inspectSource('a.ts', text)).toEqual({ executable, conditional: false });
  });
});
