import path from 'node:path';
import { pnpmAudit } from './findings.ts';
import { watch } from './watch.ts';

process.exitCode = await watch({
  root: path.join(import.meta.dirname, '../../..'),
  audit: pnpmAudit,
  environment: process.env,
  now: new Date(),
  print: console.log,
});
