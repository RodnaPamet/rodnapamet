import { describe, expect, it } from 'vitest';
import { excerpts, measure } from '../../tests/memory.ts';
import { workflows } from './workflows.ts';

const FILE = '.github/workflows/ci.yml';
const PIN = `actions/checkout@${'a'.repeat(40)}`;
const workflow = (body: string, head = 'on: pull_request\npermissions:\n  contents: read') =>
  excerpts(workflows, { [FILE]: `${head}\n${body}` });

describe('R19 workflows', () => {
  it('accepts pinned actions, local actions and a complete "required" job', () => {
    const body = `
jobs:
  test:
    steps:
      - uses: ${PIN} # v7.0.1
      - name: Install
        uses: ./.github/actions/install
  required:
    needs: test`;
    expect(workflow(body)).toEqual([]);
  });

  it.each([
    ['a tag', '- uses: actions/checkout@v7', '- uses: actions/checkout@v7'],
    ['a commit without its version', `- uses: ${PIN}`, `- uses: ${PIN}`],
    ['a branch', 'uses: a/b@main # v1', 'uses: a/b@main # v1'],
  ])('finds an action pinned to %s', (_name, row, excerpt) => {
    expect(
      workflow(
        `# steps\n# ${row}\njobs:\n  a:\n    steps:\n      ${row.replace(/^uses/u, '- uses')}`,
      ),
    ).toEqual([excerpt.replace(/^uses/u, '- uses')]);
  });

  it('checks shared actions too', () => {
    const file = '.github/actions/install/action.yml';
    expect(excerpts(workflows, { [file]: '- uses: a/b@v1' })).toEqual(['- uses: a/b@v1']);
  });

  it('finds an image that can change under its name', () => {
    const image = `node:24-slim@sha256:${'a'.repeat(64)}`;
    const dockerfile = `FROM ${image} AS base\nFROM base AS site\nFROM node:24-slim`;
    expect(excerpts(workflows, { 'deploy/Dockerfile': dockerfile })).toEqual(['FROM node:24-slim']);
    const compose = `services:\n  a:\n    image: ${image}\n  b:\n    image: rodnapamet-site:1\n  c:\n    image: postgres:18`;
    expect(excerpts(workflows, { 'deploy/compose.yaml': compose })).toEqual(['image: postgres:18']);
    const jobs = `jobs:\n  a:\n    container: ${image}\n  b:\n    container: node:24`;
    expect(workflow(jobs)).toEqual(['container: node:24']);
  });

  it.each(['pull_request_target', '[push, pull_request_target]', '{ pull_request_target: {} }'])(
    'refuses the trigger %s',
    (trigger) => {
      expect(workflow('', `on: ${trigger}\npermissions: { contents: read }`)).toEqual([
        'runs on pull_request_target',
      ]);
    },
  );

  it.each(['', 'permissions: write-all', 'permissions: { contents: read, packages: write }'])(
    'refuses a workflow that starts with "%s"',
    (permissions) => {
      expect(workflow('', `on: push\n${permissions}`)).toEqual([
        expect.stringContaining('must start with'),
      ]);
    },
  );

  it('finds a job that merging does not wait for', () => {
    const jobs = (needs: string) => `jobs:\n  a: {}\n  b: {}\n  required: { ${needs} }`;
    expect(workflow(jobs('needs: [a]'))).toEqual(['"required" does not wait for "b"']);
    expect(workflow(jobs(''))).toHaveLength(2);
  });

  it('inspects only workflows and actions', () => {
    const files = { [FILE]: 'permissions: { contents: read }', '.github/dependabot.yml': '' };
    expect(measure(workflows, files)).toEqual({ inspected: 1, findings: [] });
  });
});
