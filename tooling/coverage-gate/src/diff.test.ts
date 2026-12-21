import { describe, expect, it } from 'vitest';
import { changedLines } from './diff.ts';

describe('changedLines', () => {
  it('collects added and changed lines and ignores deletions', () => {
    const diff = [
      'diff --git a/src/a.ts b/src/a.ts',
      '--- a/src/a.ts',
      '+++ b/src/a.ts',
      '@@ -3 +3,2 @@ export function a() {',
      '-old',
      '+new',
      '+more',
      '@@ -20,4 +21,0 @@',
      '-gone',
      '@@ -30 +28 @@',
      '+one line',
      'diff --git a/src/gone.ts b/src/gone.ts',
      '--- a/src/gone.ts',
      '+++ /dev/null',
      '@@ -1,2 +0,0 @@',
      '-x',
    ].join('\n');

    expect(changedLines(diff)).toEqual(new Map([['src/a.ts', new Set([3, 4, 28])]]));
  });

  it('returns nothing for an empty diff', () => {
    expect(changedLines('')).toEqual(new Map());
  });
});
