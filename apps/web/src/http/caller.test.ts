import { describe, expect, it } from 'vitest';
import { callerOf } from './caller.ts';

const caller = (addresses: string) =>
  callerOf({ headers: new Headers({ 'x-forwarded-for': addresses }) });

describe('who calls', () => {
  it('is what our own proxy saw, and not what the caller says', () => {
    expect(caller('198.51.100.9, 192.0.2.1')).toBe('192.0.2.1');
    expect(callerOf({ headers: new Headers() })).toBe('unknown');
  });

  it('is what the header says that only our own front door writes', () => {
    const headers = new Headers({ 'x-caller': '2001:db8:1:2::1', 'x-forwarded-for': '192.0.2.1' });

    expect(callerOf({ headers }, 'x-caller')).toBe('2001:db8:1:2');
    // Then nobody can choose who they are by sending the usual list.
    expect(callerOf({ headers }, 'x-other')).toBe('unknown');
  });

  it.each([
    ['2001:db8:1:2::1', '2001:db8:1:2'],
    ['2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd', '2001:db8:1:2'],
    ['2001:db8::1', '2001:db8:0:0'],
    ['2001:db8:0:0:1::', '2001:db8:0:0'],
    ['2001:db8::5:6:7:8:9', '2001:db8:0:5'],
    ['::1', '0:0:0:0'],
    ['::', '0:0:0:0'],
    ['64:ff9b::192.0.2.1', '64:ff9b:0:0'],
  ])('is one for all addresses of a home: %s', (address, home) => {
    expect(caller(address)).toBe(home);
  });

  it('is the same person when an older address is written in the newer way', () => {
    expect(caller('::ffff:192.0.2.1')).toBe('192.0.2.1');
    expect(caller('::FFFF:192.0.2.1')).toBe('192.0.2.1');
  });
});
