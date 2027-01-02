import { isIPv6 } from 'node:net';

/**
 * From where a request comes. Whoever stands in front of the site says it in a header of their own, if
 * the settings name one. If not, it is the last address in the usual list: that is the one which our own
 * proxy saw, and the others may be invented.
 */
export const callerOf = ({ headers }: Pick<Request, 'headers'>, header?: string): string =>
  homeOf(
    (header ? headers.get(header) : headers.get('x-forwarded-for')?.split(',').at(-1))?.trim() ??
      'unknown',
  );

/**
 * One name for everything that comes from one connection. Of the newer addresses (IPv6) a single home
 * has more than anybody can count. They all begin with the same four groups.
 */
function homeOf(address: string): string {
  if (!isIPv6(address)) return address;
  const [, older] = /^::ffff:([\d.]+)$/iu.exec(address) ?? [];
  if (older) return older;
  // An older address at the end stands for two groups. Which two does not matter here.
  const [head = [], tail = []] = address
    .replace(/[\d.]+\.\d+$/u, '0:0')
    .split('::')
    .map((part) => part.split(':').filter(Boolean));
  const left = Array.from({ length: 8 - head.length - tail.length }, () => '0');
  return [...head, ...left, ...tail]
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':');
}
