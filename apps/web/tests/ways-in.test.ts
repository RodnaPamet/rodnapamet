import { readFileSync } from 'node:fs';
import path from 'node:path';
import { shareItem, type Contract } from '@rodnapamet/contracts';
import { isGuessable, MOST_SESSIONS, PASSWORD_LENGTH, SESSION_DAYS } from '@rodnapamet/domain';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { RateLimit, SharedLimit } from '../src/http/rate-limit.ts';
import { ROUTES } from './connect.ts';

/** What a route declares, as far as this page tells it. */
interface Declared {
  readonly contract: Contract;
  readonly rateLimit: RateLimit;
  readonly rateLimitFor?: SharedLimit;
  readonly handler: (...args: readonly never[]) => unknown;
}

// Gives back what a route declares, in the place of the route.
vi.mock('../src/server/route.ts', () => ({ defineRoute: (declared: Declared) => declared }));

const PAGE = readFileSync(path.join(import.meta.dirname, '../../../docs/accounts.md'), 'utf8');

const linesOf = (heading: string) => {
  const [, after = ''] = PAGE.split(`\n## ${heading}\n`);
  return after.split('\n## ', 1).join('').split('\n');
};
/** The rows of a table without the spaces that only make it straight. */
const rowsOf = (heading: string) =>
  linesOf(heading)
    .filter((line) => line.startsWith('|'))
    .map((line) => line.split('|').map((cell) => cell.trim()));

/** Whether an answer of this route lets somebody in: as a cookie for a browser, or as a token for an app. */
const letsIn = ({ contract: { path: address, response }, handler }: Declared) =>
  String(handler).includes('.keep(') ||
  // The token of a private link shows one item to somebody who is signed in already.
  (address !== shareItem.path &&
    'shape' in response &&
    Object.hasOwn(response.shape as object, 'token'));

function often(limit: RateLimit | undefined): string {
  if (limit === undefined) return '';
  if ('unlimited' in limit) return 'without a limit';
  return `${limit.requests} ${{ 60: 'a minute', 3600: 'an hour', 86_400: 'a day' }[limit.seconds]}`;
}

describe('docs/accounts.md', () => {
  let declared: readonly Declared[] = [];
  beforeAll(async () => {
    const files = await Promise.all(
      ROUTES.map(
        ({ file }) =>
          import(path.join(import.meta.dirname, '../app', file)) as Promise<
            Readonly<Record<string, Declared>>
          >,
      ),
    );
    declared = files.flatMap((file) => Object.values(file)).filter(letsIn);
  });

  it('names every address that begins a session, and how often one may try there', () => {
    const rows = declared.map(({ contract, rateLimit, rateLimitFor: shared }) => [
      `\`${contract.path}\``,
      often(rateLimit),
      `${often(shared?.limit)}${shared?.free === undefined ? '' : `, ${shared.free} free`}`,
    ]);
    expect(declared.map(({ contract }) => contract.method)).toEqual(rows.map(() => 'POST'));
    const [, , ...written] = rowsOf('How often one may try');
    expect(written.map((row) => row.slice(1, -1)).toSorted()).toEqual(rows.toSorted());
    expect(rows).toHaveLength(10);
  });

  it('says how long one stays signed in, and on how many devices', () => {
    const { web, app } = SESSION_DAYS;
    const [, , ...written] = rowsOf('How long one stays signed in');
    expect(written.map((row) => row.slice(2, -1))).toEqual([
      [`${web.idle} days`, `${app.idle} days`],
      [`${web.longest} days`, `${app.longest} days`],
    ]);
    expect(linesOf('How long one stays signed in').join(' ')).toContain(
      `at most ${MOST_SESSIONS} sessions`,
    );
  });

  it('names the words that a password can not lean on', () => {
    const text = linesOf('Which passwords are refused').join(' ');
    expect(text).toContain(`Fewer than ${PASSWORD_LENGTH.min} characters`);
    expect(text).toContain(`more than ${PASSWORD_LENGTH.max}`);
    const words = [...text.matchAll(/`(\p{L}+)`/gu)].map(([, word = '']) => word);
    expect(words).toHaveLength(4);
    for (const word of words) {
      expect(isGuessable(`${word}xkwvz`, 'ana@example.org')).toBe(true);
      expect(isGuessable(`${word}xkwvzj`, 'ana@example.org')).toBe(false);
    }
  });
});
