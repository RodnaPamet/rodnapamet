import { afterEach, describe, expect, it, vi } from 'vitest';
import { unstable_getResponseFromNextConfig as answerOf } from 'next/experimental/testing/server';

afterEach(() => {
  vi.resetModules();
});

/** The headers that Next adds to the answer for an address. */
async function headersOf(address: string) {
  const { siteHeaders } = await import('./site-headers.ts');
  const nextConfig = { headers: siteHeaders };
  return (await answerOf({ url: `https://example.test${address}`, nextConfig })).headers;
}

const policyOf = async (address: string) =>
  (await headersOf(address)).get('content-security-policy') ?? '';

it.each(['/', '/en/creed', '/api/v1/health', '/_next/static/chunk.js', '/icon.png'])(
  '%s is not guessed at, framed or opened without the safe connection',
  async (address) => {
    const headers = await headersOf(address);
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('strict-transport-security')).toBe('max-age=31536000');
    expect(headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  },
);

describe('a page', () => {
  it('loads from us and from the address of the films only', async () => {
    const policy = await policyOf('/');
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("connect-src 'self';");
    expect(policy).toContain("img-src 'self' https://www.rodnapamet.bg;");
    expect(policy).toContain("media-src 'self' https://www.rodnapamet.bg;");
  });

  it('shows files from the storage that it was built with', async () => {
    const PLACE = 'https://files.invalid/kept/';
    vi.stubEnv('NEXT_PUBLIC_DOWNLOADS_URL', PLACE);
    const policy = await policyOf('/');
    expect(policy).toContain(`img-src 'self' https://www.rodnapamet.bg ${PLACE};`);
    expect(policy).toContain(`media-src 'self' https://www.rodnapamet.bg ${PLACE};`);
    expect(policy).toContain("connect-src 'self';");
  });

  it('sends files to the storage that it was built with, or on this computer to our own', async () => {
    const PLACE = 'https://files.invalid/arriving/';
    vi.stubEnv('NEXT_PUBLIC_UPLOADS_URL', PLACE);
    expect(await policyOf('/')).toContain(`connect-src 'self' ${PLACE};`);
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'development');
    vi.resetModules();
    expect(await policyOf('/')).toContain("connect-src 'self' http://127.0.0.1:54330/quarantine/;");
  });

  it('makes no scripts from text, except while somebody develops it', async () => {
    expect(await policyOf('/')).not.toContain('unsafe-eval');
    vi.stubEnv('NODE_ENV', 'development');
    vi.resetModules();
    expect(await policyOf('/')).toContain('unsafe-eval');
  });
});

it('a file of the map is kept for a week, and a tile says how it is packed', async () => {
  const still = await headersOf('/map/still/region/vidin.svg');
  const tile = await headersOf('/map/tiles/8/144/93.pbf');
  const kept = 'public, max-age=604800';
  expect([still.get('cache-control'), tile.get('cache-control')]).toEqual([kept, kept]);
  expect(still.get('content-encoding')).toBeNull();
  expect(tile.get('content-encoding')).toBe('gzip');
  expect(tile.get('content-type')).toBe('application/vnd.mapbox-vector-tile');
  expect(tile.get('x-content-type-options')).toBe('nosniff');
});

it('an answer of the API can do nothing if a browser shows it', async () => {
  expect(await policyOf('/api/v1/health')).toBe("default-src 'none'; frame-ancestors 'none'");
});
