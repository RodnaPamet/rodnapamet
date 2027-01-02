import { randomBytes, randomUUID } from 'node:crypto';
import { trace, type Tracer } from '@opentelemetry/api';
import { expect, inject, it, vi } from 'vitest';
import { s3Files } from '../src/files-s3.ts';
import { s3Links } from '../src/links-s3.ts';

const storage = inject('storage');

/** A picture in the storage, and links to it. */
async function world() {
  const key = `copies/${randomUUID()}/small`;
  const bytes = new Uint8Array(randomBytes(5000));
  await s3Files(storage).put(key, { bytes, type: 'image/webp' });
  return { key, bytes, links: s3Links(storage) };
}

it('leads to the file, which the browser may keep as long as the link works', async () => {
  const { key, bytes, links } = await world();

  const answer = await fetch(await links.to(key, { seconds: 60, asDownload: false }));

  expect(answer.status).toBe(200);
  expect(answer.headers.get('content-type')).toBe('image/webp');
  expect(answer.headers.get('cache-control')).toBe('private, max-age=60');
  expect(answer.headers.get('content-disposition')).toBeNull();
  expect(Buffer.compare(Buffer.from(await answer.arrayBuffer()), bytes)).toBe(0);
});

it('does not count as a visit to the storage until somebody follows it', async () => {
  const visits = vi.spyOn(
    trace.getTracer('rodnapamet').constructor.prototype as Tracer,
    'startActiveSpan',
  );
  const { key, links } = await world();
  expect(visits.mock.calls.map(([what]) => what)).toEqual(['storage']);

  await links.to(key, { seconds: 60, asDownload: false });
  expect(visits).toHaveBeenCalledOnce();

  await s3Files(storage).read(key);
  expect(visits).toHaveBeenCalledTimes(2);
});

it('gives a part of it, so that people can jump in a recording', async () => {
  const { key, bytes, links } = await world();
  const address = await links.to(key, { seconds: 60, asDownload: false });

  const answer = await fetch(address, { headers: { range: 'bytes=100-199' } });

  expect(answer.status).toBe(206);
  expect(Buffer.from(await answer.arrayBuffer())).toEqual(Buffer.from(bytes.slice(100, 200)));
});

it('has the browser save an original, whatever is in it', async () => {
  const { key, links } = await world();
  const answer = await fetch(await links.to(key, { seconds: 60, asDownload: true }));
  expect(answer.headers.get('content-disposition')).toBe('attachment');
});

it('works for one file, for reading, and not for long', async () => {
  const { key, links } = await world();
  const other = await world();
  const address = await links.to(key, { seconds: 1, asDownload: false });

  expect((await fetch(address.replace(key, other.key))).status).toBe(403);
  expect((await fetch(address.replace('max-age%3D1', 'max-age%3D9'))).status).toBe(403);
  expect((await fetch(address, { method: 'PUT', body: 'x' })).status).toBe(403);
  await new Promise((resolve) => setTimeout(resolve, 2100));
  expect((await fetch(address)).status).toBe(403);
});
