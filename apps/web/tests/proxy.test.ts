import { randomBytes } from 'node:crypto';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SITE = 'https://example.test';
const PASSWORD = randomBytes(9).toString('hex');

/** Settings are read once, so every test starts with a server that has read none. */
beforeEach(() => {
  vi.resetModules();
});

async function answerTo(path: string, headers: Record<string, string> = {}) {
  const { default: proxy } = await import('../proxy.ts');
  return proxy(new NextRequest(SITE + path, { headers }));
}

async function visit(path: string, headers?: Record<string, string>) {
  const answer = await answerTo(path, headers);
  const page = answer.headers.get('x-middleware-rewrite') ?? `${SITE}${path}`;
  return {
    /** Which page is shown, or where the visitor is sent. */
    leads: (answer.headers.get('location') ?? page).replace(SITE, ''),
    moved: answer.headers.has('location'),
    cookies: answer.cookies.getAll(),
  };
}

describe('every language has its own address', () => {
  it.each([
    ['/', '/bg'],
    ['/en', '/en'],
    ['/oblast/vidin', '/bg/oblast/vidin'],
    ['/en/region/vidin', '/en/oblast/vidin'],
    ['/en/creed', '/en/veruyu'],
    ['/robots.txt', '/robots.txt'],
    ['/icon.png', '/icon.png'],
    ['/map/still/region/vidin.svg', '/map/still/region/vidin.svg'],
  ])('%s shows %s', async (path, page) => {
    expect(await visit(path)).toEqual({ leads: page, moved: false, cookies: [] });
  });

  it.each([
    ['/bg', '/'],
    ['/en/oblast/vidin', '/en/region/vidin'],
  ])('%s moves to %s', async (path, address) => {
    expect(await visit(path)).toMatchObject({ leads: address, moved: true });
  });

  it.each([
    ['/nyama', '/bg/missing'],
    ['/en/no-such-page', '/en/missing'],
    ['/oblast/atlantis', '/bg/missing'],
    ['/en/region/vidin/more', '/en/missing'],
    // The page for this has no address of its own.
    ['/en/missing', '/en/missing'],
    // Not the code of any letter.
    ['/%E0%A4%A', '/bg/missing'],
  ])('%s does not exist, so it shows %s, which nobody keeps', async (path, page) => {
    expect(await visit(path)).toEqual({ leads: page, moved: false, cookies: [] });
    expect((await answerTo(path)).headers.get('cache-control')).toBe('no-cache');
  });

  it('does not guess a language from the browser', async () => {
    expect((await visit('/', { 'accept-language': 'en-GB,en;q=0.9' })).leads).toBe('/bg');
  });
});

it.each([
  ['/', true],
  ['/oblast/vidin', true],
  ['/favicon.ico', true],
  ['/apiary', true],
  ['/_next/static/chunk.js', false],
  ['/api/health', false],
])('looks at %s: %s', async (url, looks) => {
  const { config } = await import('../proxy.ts');
  expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(looks);
});

describe('the samples for new sections', () => {
  const SAMPLES = [
    ['/obraztsi', '/bg/obraztsi'],
    ['/en/patterns/tree', '/en/obraztsi/darvo'],
  ] as const;

  it.each(SAMPLES)('%s does not exist for visitors', async (path) => {
    expect((await visit(path)).leads).toMatch(/^\/(?:bg|en)\/missing$/u);
  });

  it.each(SAMPLES)('%s is there on the computer of whoever builds the site', async (path, page) => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(await visit(path)).toMatchObject({ leads: page, moved: false });
  });

  it.each(SAMPLES)('%s is there on a test site', async (path, page) => {
    vi.stubEnv('STAGING_PASSWORD', PASSWORD);
    const authorization = `Basic ${btoa(`somebody:${PASSWORD}`)}`;
    expect(await visit(path, { authorization })).toMatchObject({ leads: page, moved: false });
  });
});

describe('a test site', () => {
  beforeEach(() => {
    vi.stubEnv('STAGING_PASSWORD', PASSWORD);
    vi.stubEnv('VERSION', '2026-12-22.0120.8fc1f4c');
  });

  it.each(['/', '/en/region/vidin', '/bg', '/robots.txt', '/bg.segments/_tree.segment.rsc'])(
    'shows nothing of %s without its password',
    async (path) => {
      const answer = await answerTo(path);
      expect(answer.status).toBe(401);
      expect(answer.headers.get('www-authenticate')).toMatch(/^Basic /u);
      expect(await answer.text()).toBe('');
      expect(answer.cookies.getAll()).toEqual([]);
    },
  );

  it.each(['/en/region/vidin', '/no-such-page', '/robots.txt', '/beliefs'])(
    'lets nobody keep %s for others',
    async (path) => {
      const authorization = `Basic ${btoa(`somebody:${PASSWORD}`)}`;
      const answer = await answerTo(path, { authorization });
      expect(answer.headers.get('cache-control')).toBe('private, no-cache');
    },
  );

  it('shows the page with it, and which version it is', async () => {
    const authorization = `Basic ${btoa(`somebody:${PASSWORD}`)}`;
    const { leads, cookies } = await visit('/en/region/vidin', { authorization });
    expect(leads).toBe('/en/oblast/vidin');
    expect(cookies).toEqual([
      expect.objectContaining({ name: 'rp-version', value: '2026-12-22.0120.8fc1f4c' }),
    ]);
  });
});
