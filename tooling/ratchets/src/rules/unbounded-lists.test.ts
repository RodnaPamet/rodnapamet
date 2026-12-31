import { describe, expect, it } from 'vitest';
import { excerpts, measure } from '../../tests/memory.ts';
import { unboundedLists } from './unbounded-lists.ts';

const SCHEMA = {
  'packages/db/prisma/schema.prisma':
    'model Person {\n  children Person[]\n  years Int[]\n  home Place?\n}',
};
const check = (text: string) =>
  excerpts(unboundedLists, { ...SCHEMA, 'packages/db/src/a.ts': text });

describe('R12 unbounded lists', () => {
  it.each([
    'tx.person.findMany()',
    'tx.person.findMany({ where: { id } })',
    'tx.person.findMany(options)',
    "tx.person.groupBy({ by: ['family'] })",
    'tx.$queryRaw`SELECT * FROM person WHERE id = ${id}`',
  ])('finds %s', (text) => {
    expect(check(text)).toEqual([text]);
  });

  it.each([
    ['tx.person.findUnique({ include: { children: true } })', 'children: true'],
    [
      'tx.person.findUnique({ select: { children: { select: { id: true } } } })',
      'children: { select: { id: true } }',
    ],
    ['tx.person.findMany({ take: 9, include: { children } })', 'children'],
    [
      'tx.person.findUnique({ select: { _count: true, home: { select: { children: {} } } } })',
      'children: {}',
    ],
  ])('finds the nested list in %s', (text, excerpt) => {
    expect(check(text)).toEqual([excerpt]);
  });

  it.each([
    'tx.person.findMany({ take: 20 })',
    'tx.person.findMany({ take, include: { children: { take: 50 }, home: true } })',
    'tx.person.findUnique({ where: { id } })',
    'tx.$queryRaw`SELECT * FROM person LIMIT ${limit}`',
    'tx.$queryRaw`SELECT count(*) FROM person`',
    'tx.$executeRaw`DELETE FROM person`',
    'Map.groupBy(people, ({ family }) => family)',
    'Object.groupBy(people, ({ family }) => family)',
    'tx.person.findUnique({ select: { _count: { select: { children: { where } } } } })',
    'tx.person.findUnique({ select: { years: true } })',
  ])('accepts %s', (text) => {
    expect(check(text)).toEqual([]);
  });

  it('counts what it inspected, and leaves out tests and generated code', () => {
    const text = 'tx.person.findMany()';
    const files = {
      'packages/db/src/a.test.ts': text,
      'packages/db/src/generated/a.ts': text,
      'packages/domain/src/a.ts': text,
      'apps/web/app/page.tsx': 'tx.person.findMany({ take: 1 })',
    };
    expect(measure(unboundedLists, files)).toEqual({ inspected: 1, findings: [] });
  });
});
