import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { accessTable } from '../scripts/access-table.ts';

it('is written down as the policy is now: run "pnpm access-table" when this fails', () => {
  const page = readFileSync(new URL('../../../docs/access.md', import.meta.url), 'utf8');
  expect(page).toContain(accessTable());
});
