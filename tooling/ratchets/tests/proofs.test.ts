import { openRepository } from '@rodnapamet/repository';
import { describe, expect, it } from 'vitest';

const repository = openRepository(new URL('../../..', import.meta.url).pathname);
const LIST = 'docs/hardening/3H-sign-in.md';

/** How many points each section of the standard has at levels 1 and 2. Section 6.7 is all of level 3. */
const SECTIONS = {
  '6.1': 3,
  '6.2': 12,
  '6.3': 4,
  '6.4': 4,
  '6.5': 5,
  '6.6': 3,
  '6.8': 4,
  '7.1': 3,
  '7.2': 4,
  '7.3': 2,
  '7.4': 5,
  '7.5': 2,
  '7.6': 2,
};
const ASKED = Object.entries(SECTIONS).flatMap(([section, points]) =>
  Array.from({ length: points }, (_, index) => `${section}.${String(index + 1)}`),
);

interface Point {
  readonly number: string;
  readonly text: string;
}

/** The points of a list: "- **6.1.1** What is asked. Proof: `a.test.ts` “the name of a test”." */
function pointsOf(page: string): Point[] {
  return page
    .split(/\n(?=- \*\*|#|\n)/u)
    .map((part) => part.trim().replaceAll(/\s+/gu, ' '))
    .flatMap((part) => {
      const found = /^- \*\*(?<number>\d+\.\d+\.\d+)\*\* (?<text>.+)$/u.exec(part)?.groups;
      return found ? [{ number: found['number'] ?? '', text: found['text'] ?? '' }] : [];
    });
}

/** The files that somebody can mean by the end of a path. */
const filesNamed = (name: string, files: readonly string[]) =>
  files.filter((file) => file === name || file.endsWith(`/${name}`));

const MEANT_BY_PATTERNS = /[\\^$.*+?()[\]{}|]/gu;

/** Whether the code has a test, or a group of tests, with this name. "…" stands for anything. */
function hasTest(code: string, name: string): boolean {
  const parts = name
    .split('…')
    .map((part) =>
      part.replace(MEANT_BY_PATTERNS, String.raw`\$&`).replaceAll("'", String.raw`\\?'`),
    );
  return new RegExp(String.raw`\(\s*(['"\x60])${parts.join('[^\n]*')}\1`, 'u').test(code);
}

function wrongWith(
  { number, text }: Point,
  files: readonly string[],
  read: (file: string) => string,
): string[] {
  const proofs = [...text.matchAll(/`(?<file>[^`]+\.test\.tsx?)`(?<names>(?:,? “[^”]+”)*)/gu)];
  if (proofs.length === 0) {
    return text.includes(' No test: ') ? [] : [`${number} has no proof`];
  }
  return proofs.flatMap(({ groups }) => {
    const name = groups?.['file'] ?? '';
    const [file, ...others] = filesNamed(name, files);
    if (file === undefined || others.length > 0) {
      return [`${number}: ${name} is the end of ${file ? 'several paths' : 'no path'}`];
    }
    const tests = [...(groups?.['names'] ?? '').matchAll(/“(?<test>[^”]+)”/gu)];
    if (tests.length === 0) return [`${number} names no test of ${name}`];
    return tests
      .map((test) => test.groups?.['test'] ?? '')
      .filter((test) => !hasTest(read(file), test))
      .map((test) => `${number}: ${name} has no test “${test}”`);
  });
}

describe('the list of what the standard asks of sign-in and sessions', () => {
  const page = repository.read(LIST);
  const points = pointsOf(page);

  it('has every point once, in order', () => {
    const numbers = points.map(({ number }) => number);
    expect(numbers.filter((number) => /^[67]\./u.test(number))).toEqual(ASKED);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('names for each point tests that exist', () => {
    const wrong = points.flatMap((point) =>
      wrongWith(point, repository.files, (file) => repository.read(file)),
    );
    expect(wrong).toEqual([]);
  });

  it('says at the beginning where we do something else', () => {
    const said = /^We do something else at .*?\.\s/msu.exec(page)?.[0] ?? '';
    const different = points.filter(({ text }) => text.includes('**Differs.**'));
    expect([...said.matchAll(/\d+\.\d+\.\d+/gu)].map(([number]) => number)).toEqual(
      different.map(({ number }) => number),
    );
  });
});

describe('a point with a planted fault', () => {
  const files = ['a/one.test.ts', 'a/two.test.ts', 'b/two.test.ts'];
  const code = [
    "it('works once', () => {});",
    "it.each([1])('is \\'%s\\'', () => {});",
    'describe(`waits for ${TEN} minutes`, () => {});',
    "const said = 'only a text';",
  ].join('\n');
  const check = (line: string) =>
    pointsOf(`# List\n\n${line}\n`).flatMap((point) => wrongWith(point, files, () => code));

  it.each([
    ['- **6.1.1** We do. Proof: `one.test.ts` “works once”, “waits for … minutes”.', []],
    ["- **6.1.1** We do. Proof: `a/two.test.ts`\n  “is '%s'”; `one.test.ts` “works once”.", []],
    ['- **6.1.1** We have none of it. No test: there is nothing to try.', []],
    ['- **6.1.1** We do.', ['6.1.1 has no proof']],
    ['- **6.1.1** Proof: `one.test.ts`.', ['6.1.1 names no test of one.test.ts']],
    ['- **6.1.1** Proof: `ne.test.ts` “works once”.', ['6.1.1: ne.test.ts is the end of no path']],
    [
      '- **6.1.1** Proof: `two.test.ts` “works once”.',
      ['6.1.1: two.test.ts is the end of several paths'],
    ],
    [
      '- **6.1.1** Proof: `one.test.ts` “works once”, “works”, “only a text”.',
      ['6.1.1: one.test.ts has no test “works”', '6.1.1: one.test.ts has no test “only a text”'],
    ],
  ])('is found: %s', (line, wrong) => {
    expect(check(line)).toEqual(wrong);
  });
});

it('names in the pages about hardening only tests that exist', () => {
  const pages = repository.files.filter((file) => /^docs\/hardening\/.+\.md$/u.test(file));
  const named = pages.flatMap((page) =>
    [...repository.read(page).matchAll(/`(?<file>[^`\s]+\.test\.tsx?)`/gu)].map(
      ({ groups }) => groups?.['file'] ?? '',
    ),
  );
  expect(named.length).toBeGreaterThan(50);
  expect(named.filter((name) => filesNamed(name, repository.files).length === 0)).toEqual([]);
});
