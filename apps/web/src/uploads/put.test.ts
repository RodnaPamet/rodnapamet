// @vitest-environment jsdom
import { randomUUID } from 'node:crypto';
import { s3Quarantine } from '@rodnapamet/core/quarantine/s3';
import type {} from '@rodnapamet/core/testing/storage';
import { afterEach, beforeEach, describe, expect, inject, it, onTestFinished, vi } from 'vitest';
import { put, SILENCE } from './put.ts';

const course = (signal = new AbortController().signal) => ({ signal, onSent: vi.fn() });

describe('with a real storage, which stands at another address than the page', () => {
  /** An address for a first part of five bytes. */
  async function waiting() {
    const quarantine = s3Quarantine(inject('storage'));
    const key = `test/${randomUUID()}`;
    const upload = { key, id: await quarantine.begin(key, 'image/jpeg') };
    onTestFinished(() => quarantine.giveUp(upload));
    const address = await quarantine.address(upload, { number: 1, size: 5 });
    return { address, parts: () => quarantine.parts(upload) };
  }

  it('brings the bytes there, and tells how many have left', async () => {
    const { address, parts } = await waiting();
    const now = course();
    await expect(put(address, new Blob(['ab', 'cde']), now)).resolves.toBe(true);
    expect(await parts()).toMatchObject([{ number: 1, size: 5 }]);
    expect(now.onSent).toHaveBeenLastCalledWith(5);
  });

  it('says that the storage refused other bytes than the server wrote down', async () => {
    const { address, parts } = await waiting();
    await expect(put(address, new Blob(['too many']), course())).resolves.toBe(false);
    expect(await parts()).toEqual([]);
  });

  it('sends nothing that is stopped already', async () => {
    const { address, parts } = await waiting();
    await expect(put(address, new Blob(['abcde']), course(AbortSignal.abort()))).resolves.toBe(
      false,
    );
    expect(await parts()).toEqual([]);
  });
});

it('says that there is no connection', async () => {
  // Nobody listens there. The browser writes about it to its console.
  vi.spyOn(console, 'error').mockReturnValue();
  await expect(put('http://127.0.0.1:1/', new Blob(['abcde']), course())).resolves.toBe(false);
});

describe('with a connection on which nothing moves', () => {
  const requests: Quiet[] = [];
  class Quiet {
    readonly upload: { onprogress?: (event: { loaded: number }) => void } = {};
    readonly status = 0;
    readonly open = vi.fn();
    readonly send = vi.fn();
    onloadend?: () => void;
    readonly abort = vi.fn(() => this.onloadend?.());
    constructor() {
      requests.push(this);
    }
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('XMLHttpRequest', Quiet);
    requests.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives up some time after the last byte has left', async () => {
    const now = course();
    const isThere = put('https://files.invalid/', new Blob(['abcde']), now);
    vi.advanceTimersByTime(SILENCE - 1);
    requests[0]?.upload.onprogress?.({ loaded: 3 });
    vi.advanceTimersByTime(SILENCE - 1);
    expect(requests[0]?.abort).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await expect(isThere).resolves.toBe(false);
    expect(now.onSent.mock.calls).toEqual([[3]]);
  });

  it('ends as soon as somebody stops it', async () => {
    const stop = new AbortController();
    const isThere = put('https://files.invalid/', new Blob(['abcde']), course(stop.signal));
    stop.abort();
    await expect(isThere).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
