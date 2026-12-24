import { describe, expect, it } from 'vitest';
import { excerpts, measure } from '../../tests/memory.ts';
import { onlyRedact } from './only-redact.ts';

const HANDLER = 'apps/web/src/server/people.ts';
const handler = (code: string) => excerpts(onlyRedact, { [HANDLER]: code });

describe('R6 only redact', () => {
  it.each([
    'const person = row as ShownPerson;',
    'const person = row as unknown as Shown<Row>;',
    'const tree = { people } as { people: readonly ShownPerson[] };',
    'const person = <ShownPerson>row;',
    'const person = row as never;',
    'const answer = { person: row } as Answer<typeof getPerson>;',
    'const isFine = (row: Row): row is ShownPerson => true;',
    'function check(row: Row): asserts row is Shown<Row> {}',
    'const person = row as domain.ShownPerson;',
  ])('finds %s', (code) => {
    expect(handler(code)).toHaveLength(1);
  });

  it.each([
    "import { type ShownPerson as Person } from '@rodnapamet/domain';",
    "export type { Shown as Fine } from '@rodnapamet/domain';",
    'type Person = ShownPerson;',
    'type People = readonly ShownPerson[];',
    'interface Person extends ShownPerson {}',
    'interface Person extends Base, Shown<Row> {}',
  ])('finds another name for the type: %s', (code) => {
    expect(handler(code)).toHaveLength(1);
  });

  it.each([
    'const person = redact(viewer, row, context);',
    'const kinds = ["birth"] as const;',
    'const body = answer.body as Own;',
    "import type { ShownPerson, ShownTree as ShownFamily } from '@rodnapamet/domain';",
    'type ShownRelative = ShownPerson & { relation: string };',
    'interface ShownRelative extends ShownPerson {}',
    'type Props = { person: ShownPerson };',
    'interface Props { person: ShownPerson }',
    'type Name = string;',
    'const Shown = 1 as number;',
  ])('accepts %s', (code) => {
    expect(handler(code)).toEqual([]);
  });

  it('trusts two files and the tests, and counts what it has looked at', () => {
    const code = 'export const shown = row as ShownPerson;';
    const files = {
      'packages/domain/src/visibility/redact.ts': code,
      'packages/contracts/src/person.ts': code,
      'packages/contracts/src/person.test.ts': code,
      'apps/web/tests/setup.ts': code,
      'docs/visibility.md': code,
      [HANDLER]: 'const size = row as Size;',
    };
    expect(measure(onlyRedact, files)).toEqual({ inspected: 1, findings: [] });
  });
});
