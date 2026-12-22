import { afterEach, expect, it, vi } from 'vitest';
import { begin, endAfterMistakes } from '../src/program.ts';
import { siteSettings } from '../src/settings.ts';

const { error, warn } = console;
const listeners = process.listeners('uncaughtException');

afterEach(() => {
  Object.assign(console, { error, warn });
  process.removeAllListeners('uncaughtException');
  for (const listener of listeners) process.on('uncaughtException', listener);
});

const watched = () => ({
  exit: vi.spyOn(process, 'exit').mockReturnValue(undefined as never),
  problems: vi.spyOn(process.stderr, 'write').mockReturnValue(true),
  log: vi.spyOn(process.stdout, 'write').mockReturnValue(true),
});

it('hands over the settings', () => {
  expect(begin(siteSettings, { NODE_ENV: 'test' }).rateLimitSecret).toContain('development');
  expect(console).toMatchObject({ error, warn });
});

it('ends the program when settings are wrong, and names them', () => {
  const { exit, problems } = watched();
  begin(siteSettings, { NODE_ENV: 'production' });

  expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  expect(problems.mock.calls[0]?.[0]).toContain('RATE_LIMIT_SECRET is missing.');
});

it('does not hide a mistake of our own as a problem with settings', () => {
  const broken = () => {
    throw new RangeError('ours');
  };

  expect(() => begin(broken, { NODE_ENV: 'test' })).toThrow('ours');
});

it('keeps texts of errors out of the log of a server', () => {
  const { exit, log } = watched();
  begin(() => undefined, { NODE_ENV: 'production' });
  // eslint-disable-next-line no-console -- This is what a library does.
  console.error(new RangeError('Иван Примеров'));
  endAfterMistakes({ NODE_ENV: 'production' });
  process.listeners('uncaughtException').at(-1)?.(new TypeError('Иван'), 'uncaughtException');

  expect(log.mock.calls.map(([line]) => JSON.parse(String(line)) as object)).toEqual([
    expect.objectContaining({ broken: expect.objectContaining({ name: 'RangeError' }) as object }),
    expect.objectContaining({ broken: expect.objectContaining({ name: 'TypeError' }) as object }),
  ]);
  expect(JSON.stringify(log.mock.calls)).not.toContain('Иван');
  expect(exit).toHaveBeenCalledExactlyOnceWith(1);
});

it('leaves mistakes to Node on the computer of a developer', () => {
  endAfterMistakes({ NODE_ENV: 'development' });

  expect(process.listeners('uncaughtException')).toEqual(listeners);
});
