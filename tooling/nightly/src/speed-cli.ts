import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { prepareK6 } from './k6.ts';
import { measureWith, type Pages } from './measure.ts';
import { measureNight } from './night.ts';

/** Measures the site at SITE. docs/ci.md says how to start one worth measuring. */
const root = path.join(import.meta.dirname, '../../..');
const k6 = prepareK6(path.join(homedir(), '.cache'), (words, folder) => {
  console.log('Building k6. This takes about a minute, and only the first time.');
  execFileSync('go', words, { env: { ...process.env, GOBIN: folder }, stdio: 'inherit' });
});

process.exitCode = await measureNight({
  site: process.env['SITE'] ?? 'http://127.0.0.1:3000',
  pages: JSON.parse(readFileSync(path.join(root, 'speed.json'), 'utf8')) as Pages,
  session: process.env['SESSION'],
  measure: measureWith(k6),
  history: path.join(root, 'tooling/nightly/speed-history.json'),
  commit: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(),
  now: new Date(),
  print: console.log,
});
