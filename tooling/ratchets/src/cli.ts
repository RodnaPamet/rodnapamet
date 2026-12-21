import { execFileSync } from 'node:child_process';
import { RULES } from './rules/index.ts';
import { runRatchets } from './run.ts';

process.exitCode = runRatchets({
  root: execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(),
  baseRef: process.env['RATCHET_BASE'] ?? 'origin/main',
  rules: RULES,
  today: new Date(),
  print: console.log,
});
