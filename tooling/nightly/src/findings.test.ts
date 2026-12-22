import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  findAdvisories,
  findExpiredExemptions,
  pnpmAudit,
  proveThatHolesAreFound,
} from './findings.ts';

const ADVISORY = {
  github_advisory_id: 'GHSA-aaaa-bbbb-cccc',
  module_name: 'leaky',
  severity: 'high',
  vulnerable_versions: '<1.2.3',
  recommendation: 'Upgrade to version 1.2.3 or later',
  findings: [{ paths: ['.>one>leaky', '.>two>leaky'] }],
};
const answering = (answer: unknown) => () => Promise.resolve(JSON.stringify(answer));

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'findings-'));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

describe('findAdvisories', () => {
  it('describes each advisory once', async () => {
    const audit = answering({ advisories: { 1: ADVISORY, 2: ADVISORY } });
    const [finding, ...others] = await findAdvisories('/', audit);
    expect(others).toEqual([]);
    expect(finding).toMatchObject({
      key: 'GHSA-aaaa-bbbb-cccc',
      title: 'leaky has a known security hole (high, GHSA-aaaa-bbbb-cccc)',
    });
    expect(finding?.text).toContain('Upgrade to version 1.2.3 or later.');
    expect(finding?.text).toContain('- `.>two>leaky`');
  });

  it('is quiet when nothing is known', async () => {
    expect(await findAdvisories('/', answering({ advisories: {} }))).toEqual([]);
  });

  it.each(['{"error":{"code":"ERR_PNPM_AUDIT"}}', 'Bad gateway', ''])(
    'does not take the answer %j for good news',
    async (answer) => {
      const audit = () => Promise.resolve(answer);
      await expect(findAdvisories('/', audit)).rejects.toThrow('could not look');
    },
  );

  it('hears from the real pnpm that a folder without a lock file cannot be judged', async () => {
    await expect(findAdvisories(folder, pnpmAudit)).rejects.toThrow('could not look');
  });
});

describe('proveThatHolesAreFound', () => {
  it('lets pnpm look at a package with known holes', async () => {
    let lock = '';
    await proveThatHolesAreFound((planted) => {
      lock = readFileSync(path.join(planted, 'pnpm-lock.yaml'), 'utf8');
      return answering({ advisories: { 1: ADVISORY } })();
    });
    expect(lock).toContain('minimist@0.0.8');
  });

  it('fails when that is not noticed', async () => {
    const blind = answering({ advisories: {} });
    await expect(proveThatHolesAreFound(blind)).rejects.toThrow('Nobody noticed');
  });
});

it('finds exceptions that have ended, from the day after', async () => {
  const exemption = (file: string, expires: string) => ({ file, reason: 'Because.', expires });
  const exemptions = [exemption('old.ts', '2027-03-01'), exemption('new.ts', '2027-03-02')];
  writeFileSync(path.join(folder, 'R3.json'), JSON.stringify({ allowed: 0, exemptions }));
  writeFileSync(path.join(folder, 'R4.json'), JSON.stringify({ allowed: 0 }));
  writeFileSync(path.join(folder, 'README.md'), 'Not a baseline.');

  const findings = await findExpiredExemptions(folder, new Date('2027-03-02T12:00:00Z'));
  expect(findings).toEqual([
    {
      key: 'R3 old.ts 2027-03-01',
      title: 'An exception from R3 has ended: old.ts',
      text: 'It ended on 2027-03-01. The reason for it was: Because.',
    },
  ]);
});
