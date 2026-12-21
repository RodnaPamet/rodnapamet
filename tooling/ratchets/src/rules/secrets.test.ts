import { describe, expect, it } from 'vitest';
import { findings } from '../../tests/memory.ts';
import { secrets } from './secrets.ts';

const check = (text: string, file = 'src/a.ts') => findings(secrets, { [file]: text });
/** Built from pieces, so that this file does not itself look like a leak. */
const join = (...parts: string[]) => parts.join('');

describe('R13 secrets', () => {
  it.each([
    ['a private key', join('-----BEGIN RSA PRIVATE', ' KEY-----')],
    ['an AWS key', join('AKIA', 'ABCDEFGHIJKLMNOP')],
    ['a GitHub token', join('ghp', '_', 'a'.repeat(36))],
    ['a Google key', join('AIza', 'b'.repeat(35))],
    ['an Anthropic key', join('sk-', 'ant-', 'c'.repeat(24))],
    ['a database address', join('postgres://app', ':hunter22', '@db.example.com/x')],
    ['a password in code', join("password: '", "correct-horse'")],
    ['a password in PHP', join("'password'", " => 'correct-horse'")],
    ['a key in an environment', join('API_KEY="', 'correct-horse"')],
  ])('finds %s without repeating it', (_name, secret) => {
    const [found, ...others] = check(`first line\nconst x = ${secret};`);
    expect(others).toEqual([]);
    expect(found?.line).toBe(2);
    expect(found?.excerpt).not.toContain(secret);
  });

  it.each([
    ['a local database', 'postgres://app:local-only@localhost:5432/x'],
    ['an address made of variables', 'postgres://${user}:${password}@db/x'],
    ['a name without a value', 'password: string; password = readPassword();'],
    ['a short label', "secret: 'none'"],
    ['a value from the environment', "password: process.env['DB_PASSWORD']"],
  ])('accepts %s', (_name, text) => {
    expect(check(text)).toEqual([]);
  });

  it.each([
    '.env',
    'apps/web/.env.production',
    'certs/server.pem',
    'apps/mobile/release.keystore',
    'apps/mobile/google-services.json',
  ])('refuses the file %s', (file) => {
    expect(check('', file)).toHaveLength(1);
  });

  it('allows an example of settings, and does not read pictures or the lock file', () => {
    expect(check('DATABASE_URL=', 'apps/web/.env.example')).toEqual([]);
    const key = join('AKIA', 'ABCDEFGHIJKLMNOP');
    expect(check(key, 'a.png')).toEqual([]);
    expect(check(key, 'pnpm-lock.yaml')).toEqual([]);
  });
});
