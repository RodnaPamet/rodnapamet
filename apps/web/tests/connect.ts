import path from 'node:path';
import { globSync } from 'node:fs';
import { createClient, type Client } from '@rodnapamet/contracts';
import type { TestDatabase } from '@rodnapamet/db/testing';
import { vi } from 'vitest';
import type { Route } from '../src/http/kernel.ts';

const APP = path.join(import.meta.dirname, '../app');
const PARAMETER = /\[(\w+)\]/gu;

/** Every file with addresses of the API, and the address that its folder stands for. */
export const ROUTES = globSync('**/route.ts', { cwd: APP })
  .toSorted()
  .map((file) => ({
    file,
    address: `/${path.dirname(file).replaceAll(path.sep, '/').replaceAll(PARAMETER, '{$1}')}`,
  }));

export const load = async (file: string) =>
  (await import(path.join(APP, file))) as Readonly<Record<string, Route>>;

export function useDatabase({ urls }: Pick<TestDatabase, 'urls'>): void {
  vi.stubEnv('APP_DATABASE_URL', urls.app);
  vi.stubEnv('SYSTEM_DATABASE_URL', urls.system);
}

/**
 * Somebody who uses our API, with the routes themselves in the place of a network. Keeps the cookies of
 * our site, as browsers do.
 */
export interface Caller {
  readonly ask: Client;
  /** What the last answer said to the browser, beside its body. */
  readonly last: () => Response | undefined;
  /** What the browser sends along, for a question that our own client refuses to ask. */
  readonly cookies: () => string;
}

export function connect(headers: Record<string, string> = {}): Caller {
  let last: Response | undefined;
  const cookies = new Map<string, string>();
  const sent = () => [...cookies.values()].join('; ');
  const ask = createClient({
    baseUrl: 'https://example.test',
    headers: () => ({ ...headers, cookie: sent() }),
    fetch: async (input, init) => {
      last = await bring(new Request(input, init));
      for (const cookie of last.headers.getSetCookie()) {
        const [pair = ''] = cookie.split(';');
        cookies.set(pair.split('=', 1).join(), pair);
      }
      return last.clone();
    },
  });
  return { ask, last: () => last, cookies: sent };
}

/** Brings a request to its route, as Next does. */
export async function bring(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  const { file, params } = find(pathname);
  const route = (await load(file))[request.method];
  if (!route) throw new Error(`No ${request.method} at ${pathname}.`);
  return route(request, { params: Promise.resolve(params) });
}

/** Like Next, prefers an address without parameters. */
function find(pathname: string) {
  const found = ROUTES.map(({ file, address }) => {
    const pattern = address.replaceAll(/\{(\w+)\}/gu, '(?<$1>[^/]+)');
    return { file, match: new RegExp(`^${pattern}$`, 'u').exec(pathname) };
  })
    .filter(({ match }) => match)
    .toSorted(
      (one, other) => Number(Boolean(one.match?.groups)) - Number(Boolean(other.match?.groups)),
    );
  if (!found[0]) throw new Error(`Nothing at ${pathname}.`);
  return { file: found[0].file, params: { ...found[0].match?.groups } };
}
