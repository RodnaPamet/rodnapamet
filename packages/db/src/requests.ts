import type { Member } from '@rodnapamet/domain';
import type { Database } from './database.ts';
import type { PrismaClient } from './generated/client.ts';
import { measured } from './measured.ts';

const [MINUTE, DAY] = [60_000, 86_400_000];

export interface Count {
  /** How many requests there were in this period, with this one. */
  readonly requests: number;
  readonly startsAgain: Date;
}

/** What is known about a request that comes with a key: whether it came before, and how it ended. */
export type Earlier =
  | { readonly state: 'new' }
  /** The same request is being answered at this moment. */
  | { readonly state: 'running' }
  /** The key belongs to a request that said something else. */
  | { readonly state: 'different' }
  | { readonly state: 'answered'; readonly status: number; readonly body: unknown };

export interface RequestLedger {
  /** Counts a request under this name, for all servers together. */
  readonly count: (bucket: string, seconds: number) => Promise<Count>;
  /** Claims the key, or says what became of the request that claimed it before. */
  readonly begin: (member: Member, key: string, requestHash: string) => Promise<Earlier>;
  /** Remembers the answer for a day. */
  readonly finish: (member: Member, key: string, status: number, body: unknown) => Promise<void>;
  /** Gives the key back after a failure, so that the same request can be sent again. */
  readonly abandon: (member: Member, key: string) => Promise<void>;
  /** Whether the database answers. */
  readonly isReachable: () => Promise<boolean>;
}

export function openLedger(app: PrismaClient, withViewer: Database['withViewer']): RequestLedger {
  return {
    count: (bucket, seconds) =>
      measured('database', async () => {
        const [row] = await app.$queryRaw<{ requests: number; starts_again: Date }[]>`
          SELECT requests, starts_again FROM count_request(${bucket}, ${seconds}::integer) LIMIT 1`;
        if (!row) throw new Error('A request was not counted.');
        return { requests: row.requests, startsAgain: row.starts_again };
      }),
    begin: (member, key, requestHash) =>
      withViewer(member, async (tx): Promise<Earlier> => {
        const id = { memberId: member.id, key };
        await tx.idempotencyKey.deleteMany({ where: { ...id, expiresAt: { lte: new Date() } } });
        // If the server dies before it answers, the key is free again after a minute.
        const claimed = await tx.idempotencyKey.createMany({
          data: { ...id, requestHash, expiresAt: new Date(Date.now() + MINUTE) },
          skipDuplicates: true,
        });
        if (claimed.count > 0) return { state: 'new' };
        const earlier = await tx.idempotencyKey.findUnique({ where: { memberId_key: id } });
        if (earlier && earlier.requestHash !== requestHash) return { state: 'different' };
        if (earlier?.status == null) return { state: 'running' };
        return { state: 'answered', status: earlier.status, body: earlier.response };
      }),
    finish: async (member, key, status, body) => {
      await withViewer(member, (tx) =>
        tx.idempotencyKey.updateMany({
          where: { memberId: member.id, key, status: null },
          data: { status, response: body as object, expiresAt: new Date(Date.now() + DAY) },
        }),
      );
    },
    abandon: async (member, key) => {
      await withViewer(member, (tx) =>
        tx.idempotencyKey.deleteMany({ where: { memberId: member.id, key, status: null } }),
      );
    },
    isReachable: () =>
      app.$queryRaw`SELECT 1 LIMIT 1`.then(
        () => true,
        () => false,
      ),
  };
}
