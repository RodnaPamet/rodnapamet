import { writeFileSync } from 'node:fs';
import { API } from './api.ts';
import { describeApi } from './openapi.ts';

/** Run it with "pnpm openapi" after a contract has changed. A test compares the file with the contracts. */
writeFileSync(
  new URL('../openapi.json', import.meta.url),
  `${JSON.stringify(describeApi(API), null, 2)}\n`,
);
