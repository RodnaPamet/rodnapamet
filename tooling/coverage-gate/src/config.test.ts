import { describe, expect, it } from 'vitest';
import { config, floors, scope } from '../tests/builders.ts';
import { loweredFloors, parseConfig, scopeOf } from './config.ts';

const valid = { path: 'packages/demo/', workspace: 'packages/demo', floors: floors(90) };
const parse = (value: unknown) => parseConfig(JSON.stringify(value));

describe('parseConfig', () => {
  it('reads scopes and exclusions', () => {
    const exclusion = {
      path: 'packages/demo/src/generated/client.ts',
      kind: 'generated',
      reason: 'Written by Prisma on every install.',
    };
    expect(parse({ scopes: [valid], exclusions: [exclusion] })).toEqual({
      scopes: [valid],
      exclusions: [exclusion],
    });
  });

  it('keeps the step a pending scope waits for', () => {
    expect(parse({ scopes: [{ ...valid, pending: '7.1' }] }).scopes[0]?.pending).toBe('7.1');
  });

  it.each([
    ['no scopes', {}, 'no scopes'],
    ['an empty list of scopes', { scopes: [] }, 'no scopes'],
    ['a path without a slash', { scopes: [{ ...valid, path: 'packages/demo' }] }, 'end in "/"'],
    ['no path', { scopes: [{}] }, 'end in "/"'],
    ['no workspace', { scopes: [{ ...valid, workspace: '' }] }, 'must name the workspace'],
    [
      'another workspace',
      { scopes: [{ ...valid, workspace: 'apps/web' }] },
      'must name the workspace',
    ],
    ['no floors', { scopes: [{ ...valid, floors: undefined }] }, 'needs a floor'],
    ['a floor over 100', { scopes: [{ ...valid, floors: floors(101) }] }, 'needs a floor'],
    ['a floor under 85', { scopes: [{ ...valid, floors: floors(84.9) }] }, 'is below 85'],
    [
      'an exclusion of unknown kind',
      { scopes: [valid], exclusions: [{ path: 'a', kind: 'hard' }] },
      'kind',
    ],
    [
      'an exclusion without a path',
      { scopes: [valid], exclusions: [{ kind: 'generated' }] },
      'kind',
    ],
    [
      'an exclusion without a real reason',
      { scopes: [valid], exclusions: [{ path: 'a', kind: 'generated', reason: 'later' }] },
      'written reason',
    ],
    [
      'a softer scope inside a stricter one',
      { scopes: [valid, { ...valid, path: 'packages/demo/src/easy/', floors: floors(85) }] },
      'is lower than in packages/demo/',
    ],
  ])('refuses %s', (_name, value, message) => {
    expect(() => parse(value)).toThrow(message);
  });
});

describe('scopeOf', () => {
  const inner = scope('packages/demo/src/visibility/');
  const outer = scope('packages/demo/');

  it('picks the most specific scope, whatever the order', () => {
    const file = 'packages/demo/src/visibility/redact.ts';
    expect(scopeOf(file, [outer, inner])).toBe(inner);
    expect(scopeOf(file, [inner, outer])).toBe(inner);
  });

  it('finds none for a file outside', () => {
    expect(scopeOf('apps/web/src/a.ts', [outer])).toBeUndefined();
  });
});

describe('loweredFloors', () => {
  it('allows floors to rise and scopes to be added', () => {
    const before = config(scope('packages/demo/'));
    const after = config(scope('packages/demo/', { floors: floors(91) }), scope('packages/new/'));
    expect(loweredFloors(before, after)).toEqual([]);
  });

  it('reports each lowered floor and each removed scope', () => {
    const before = config(scope('a/', { floors: floors(90) }), scope('b/'));
    const after = config(scope('a/', { floors: { ...floors(90), branches: 89 } }));
    expect(loweredFloors(before, after)).toEqual([
      'a/: branches floor fell from 90 to 89.',
      'b/: scope was removed. Floors only rise.',
    ]);
  });
});
