import { testDatabase } from '@rodnapamet/db/testing';
import { pretend } from '@rodnapamet/db/testing/programs';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('brings everything to the other company, and ends', async () => {
  const { urls } = await testDatabase();
  const rclone = pretend('rclone', 'cat > /dev/null; if [ "$1" = obscure ]; then echo hidden; fi');
  pretend('pg_dump', 'echo the whole database');
  const ours = 'http://files.invalid eu files id secret';
  for (const [name, value] of Object.entries({
    BACKUP_DATABASE_URL: urls.backup,
    BACKUP_SOURCE: ours,
    BACKUP_STORE: ours.replaceAll('files', 'copies'),
    BACKUP_KEY: 'locks everything that leaves this computer',
  })) {
    vi.stubEnv(name, value);
  }
  const printed = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

  await import('../src/copier.ts');

  expect(rclone.started().map((words) => words.split(' ').slice(0, 2).join(' '))).toEqual([
    'obscure -',
    'copy here:files/gone',
    expect.stringMatching(/^lsf locked:done\/\d{4}-\d\d-\d\d-database\.json$/u),
    expect.stringMatching(/^rcat locked:database\/.+\.dump$/u),
    expect.stringMatching(/^rcat locked:done\/.+-database\.json$/u),
    expect.stringMatching(/^lsf locked:done\/.+-files\.json$/u),
    'sync here:files',
    expect.stringMatching(/^rcat locked:done\/.+-files\.json$/u),
  ]);
  const lines = printed.mock.calls.map(([line]) => JSON.parse(String(line)) as object);
  expect(lines.at(-1)).toMatchObject({ task: 'backup', outcome: 'done' });
});
