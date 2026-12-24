import { MOST_SESSIONS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { signIn } from '../../src/accounts/index.ts';
import { accounts, BROWSER, count, DAY, EMAIL, PASSWORD, PHONE } from './tools.ts';

describe('signing in', () => {
  it('begins a session on each device', async () => {
    const { join, enter, whoHas } = await accounts();
    const first = await whoHas(await join());
    const second = await whoHas(await enter(PHONE));

    expect(second?.member).toEqual(first?.member);
    expect(second?.session).not.toBe(first?.session);
  });

  it('ends the session that this browser had before', async () => {
    const { join, whoHas, tools } = await accounts();
    const before = await join();
    const session = (await whoHas(before))?.session;
    const after = await signIn(
      { email: EMAIL, password: PASSWORD },
      { ...BROWSER, session },
      tools,
    );

    expect(await whoHas(before)).toBeUndefined();
    expect(await whoHas(after)).toBeDefined();
  });

  it('works with the same password for as long as its member likes', async () => {
    const { join, enter, clock, whoHas } = await accounts();
    const { member } = (await whoHas(await join())) ?? {};
    clock.advance(10 * 365 * DAY);

    expect((await whoHas(await enter()))?.member).toEqual(member);
  });

  it('makes room for one more device where somebody has too many', async () => {
    const { database, clock, join, enter, whoHas } = await accounts();
    const oldest = await join();
    await database.admin.query(
      `INSERT INTO session (id, member_id, token_hash, kind, device, created_at, last_used_at,
         idle_seconds, expires_at, ends_at)
       SELECT gen_random_uuid(), member_id, sha256(n::text::bytea), kind, device, created_at,
         last_used_at + make_interval(secs => n), idle_seconds, expires_at, ends_at
       FROM session, generate_series(1, $1::int) AS n`,
      [MOST_SESSIONS - 1],
    );
    clock.advance(3_600_000);
    const newest = await enter();

    expect(await count(database, 'session')).toBe(MOST_SESSIONS);
    expect(await whoHas(oldest)).toBeUndefined();
    expect(await whoHas(newest)).toBeDefined();
  });
});

describe('a stranger', () => {
  it('hears the same for a wrong password and for an unknown address', async () => {
    const { database, join, tools } = await accounts();
    await join();
    const answers = await Promise.allSettled(
      [EMAIL, 'nobody@example.org'].map((email) =>
        signIn({ email, password: 'гора зелена над село' }, BROWSER, tools),
      ),
    );

    const [wrong, unknown] = answers.map((answer) =>
      answer.status === 'rejected' ? (answer.reason as Error) : undefined,
    );
    expect(wrong).toMatchObject({ code: 'unauthenticated', details: {} });
    expect(unknown).toEqual(wrong);
    expect(await count(database, 'session')).toBe(1);
  });

  it('waits as long for an unknown address as for a wrong password', async () => {
    const { join, tools } = await accounts();
    await join();
    const timeFor = async (email: string) => {
      const start = performance.now();
      await signIn({ email, password: 'гора зелена над село' }, BROWSER, tools).catch(
        () => undefined,
      );
      return performance.now() - start;
    };
    const times: Record<'known' | 'unknown', number[]> = { known: [], unknown: [] };
    // In turns, so that whatever else the computer does slows both down.
    for (let turn = 0; turn < 15; turn += 1) {
      times.known.push(await timeFor(EMAIL));
      times.unknown.push(await timeFor(`nobody${turn}@example.org`));
    }
    const middle = (values: number[]) => values.toSorted((a, b) => a - b)[7] ?? Number.NaN;
    const ratio = middle(times.unknown) / middle(times.known);

    // Without the work for nobody it is about one thirtieth.
    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(2);
  });
});
