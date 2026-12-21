import { execFileSync } from 'node:child_process';
import { runGate } from './run.ts';
import { stampWorkspace } from './sources.ts';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();

if (process.argv[2] === 'stamp') {
  stampWorkspace(root, process.cwd());
} else {
  process.exitCode = runGate({
    root,
    baseRef: process.env['COVERAGE_BASE'] ?? 'origin/main',
    print: console.log,
  });
}
