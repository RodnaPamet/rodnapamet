import { readFileSync, writeFileSync } from 'node:fs';
import { withAccessTable } from './access-table.ts';

/** Run it with "pnpm access-table" after the policy has changed. A test compares the page with the policy. */
const page = new URL('../../../docs/access.md', import.meta.url);
writeFileSync(page, withAccessTable(readFileSync(page, 'utf8')));
