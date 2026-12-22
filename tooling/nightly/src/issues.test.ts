import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { json } from 'node:stream/consumers';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Finding } from './findings.ts';
import { keepIssues, type GitHub } from './issues.ts';

const NOW = new Date('2027-01-20T02:00:00Z');
const HOLE: Finding = { key: 'GHSA-1', title: 'leaky has a hole', text: 'Upgrade it.' };

let issues: object[];
let changes: { request: string; body: unknown }[];
let status: number;
let server: Server;
let github: GitHub;

beforeEach(async () => {
  issues = [];
  changes = [];
  status = 200;
  server = createServer((request, response) => {
    if (request.headers.authorization !== 'Bearer night') status = 401;
    const answer = (body: object) => response.writeHead(status).end(JSON.stringify(body));
    if (request.method === 'GET') answer(issues);
    else {
      void json(request).then((body) => {
        changes.push({ request: `${request.method} ${request.url}`, body });
        answer({});
      });
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  github = { api: `http://127.0.0.1:${port}`, repository: 'our/code', token: 'night' };
});
afterEach(() => {
  server.close();
});

const issue = (number: number, key: string, created: string, login = 'github-actions[bot]') => ({
  number,
  body: `Text.\n\n<!-- nightly: ${key} -->`,
  created_at: `${created}T02:00:00Z`,
  user: { login },
});

it('opens an issue for something new, with a last day', async () => {
  expect(await keepIssues(github, [HOLE], NOW)).toEqual([]);
  expect(changes.map(({ request }) => request)).toEqual(['POST /repos/our/code/issues']);
  const { title, body } = changes[0]?.body as Record<'title' | 'body', string>;
  expect(title).toBe('leaky has a hole');
  expect(body).toMatch(/^Upgrade it\./u);
  expect(body).toContain('by 3 February 2027.');
  expect(body).toContain('<!-- nightly: GHSA-1 -->');
});

it.each([
  ['2027-01-06', []],
  ['2027-01-05', ['#7 has been open since 2027-01-05T02:00:00Z: leaky has a hole']],
])('knows an issue from %s and counts its days', async (created, overdue) => {
  issues = [issue(7, 'GHSA-1', created)];
  expect(await keepIssues(github, [HOLE], NOW)).toEqual(overdue);
  expect(changes).toEqual([]);
});

it('closes an issue when its problem is gone', async () => {
  issues = [issue(7, 'GHSA-1', '2027-01-01'), issue(8, 'GHSA-2', '2027-01-01')];
  await keepIssues(github, [HOLE], NOW);
  expect(changes).toEqual([
    { request: 'PATCH /repos/our/code/issues/8', body: { state: 'closed' } },
  ]);
});

it('leaves issues of people alone, also when they copy the mark', async () => {
  issues = [
    issue(1, 'GHSA-9', '2027-01-01', 'somebody'),
    { ...issue(2, '', '2027-01-01'), body: null },
    { ...issue(3, 'GHSA-9', '2027-01-01'), user: null },
  ];
  await keepIssues(github, [], NOW);
  expect(changes).toEqual([]);
});

it('says when GitHub refuses', async () => {
  status = 403;
  await expect(keepIssues(github, [], NOW)).rejects.toThrow('GitHub answered with 403.');
});
