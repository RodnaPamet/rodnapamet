import { expect, it } from 'vitest';
import { VISITOR } from './viewer.ts';

it('knows nothing about somebody who has not signed in', () => {
  expect(VISITOR).toEqual({ kind: 'visitor' });
});
