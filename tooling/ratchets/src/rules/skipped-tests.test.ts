import { describe, expect, it } from 'vitest';
import { excerpts, repositoryOf } from '../../tests/memory.ts';
import { skippedTests } from './skipped-tests.ts';

const check = (text: string) => excerpts(skippedTests, { 'src/a.test.ts': text });

describe('R16 skipped tests', () => {
  it.each([
    "it.skip('a', () => {});",
    "test.only('a', () => {});",
    "describe.skip('a', () => {});",
    "describe.concurrent.only('a', () => {});",
    "test.describe.skip('a', () => {});",
    "it.todo('a');",
    "test.fixme('a', () => {});",
    "it.skipIf(process.env.CI)('a', () => {});",
    "xit('a', () => {});",
    "fdescribe('a', () => {});",
  ])('finds %s', (text) => {
    expect(check(text)).toHaveLength(1);
  });

  it.each([
    "it('skips the empty rows', () => {});",
    "it.each([1])('a', () => {});",
    'iterator.skip(2);',
    'page().skip();',
    'const fit = scale(xit);',
  ])('accepts %s', (text) => {
    expect(check(text)).toEqual([]);
  });

  it('inspects only tests', () => {
    const files = { 'src/a.ts': "it.skip('a');", 'e2e/b.spec.ts': '' };
    expect(skippedTests.measure(repositoryOf(files))).toEqual({ inspected: 1, findings: [] });
  });
});
