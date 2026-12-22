import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { watch } from './watch.ts';

const ADVISORY = {
  github_advisory_id: 'GHSA-1',
  module_name: 'leaky',
  severity: 'high',
  vulnerable_versions: '<2',
  recommendation: 'Upgrade',
  findings: [],
};
const ISSUE = {
  number: 7,
  body: '<!-- nightly: GHSA-1 -->',
  created_at: '2027-01-01T02:00:00Z',
  user: { login: 'github-actions[bot]' },
};

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'watch-'));
  mkdirSync(path.join(root, 'tooling/ratchets/baselines'), { recursive: true });
});
afterEach(() => {
  rmSync(root, { recursive: true });
});

async function run(now: string, environment = {}) {
  const lines: string[] = [];
  const audit = () => Promise.resolve(JSON.stringify({ advisories: { 1: ADVISORY } }));
  const print = (line: string) => lines.push(line);
  const code = await watch({ root, audit, environment, now: new Date(now), print });
  return { code, lines };
}

it('only prints what it found on a computer of our own', async () => {
  expect(await run('2027-03-01')).toEqual({
    code: 0,
    lines: ['leaky has a known security hole (high, GHSA-1)', '1 known problems.'],
  });
});

it('fails on GitHub once a problem has waited too long', async () => {
  const server = createServer((_, response) => response.end(JSON.stringify([ISSUE])));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const environment = {
    GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    GITHUB_REPOSITORY: 'our/code',
    GITHUB_TOKEN: 'night',
  };
  expect((await run('2027-01-10', environment)).code).toBe(0);
  const late = await run('2027-01-20', environment);
  expect(late.code).toBe(1);
  expect(late.lines.at(-1)).toContain('#7 has been open since');
  server.close();
});
