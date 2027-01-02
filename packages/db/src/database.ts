import { PrismaPg } from '@prisma/adapter-pg';
import type { Member, Viewer } from '@rodnapamet/domain';
import { openDeliveries, type Deliveries } from './deliveries.ts';
import { PrismaClient, type Prisma } from './generated/client.ts';
import { measured } from './measured.ts';
import { openLedger, type RequestLedger } from './requests.ts';
import { openSessions, type Sessions } from './sessions.ts';

export interface DatabaseOptions {
  /** Address for the role rodnapamet_app, which answers people's requests. */
  readonly appUrl: string;
  /** Address for the role rodnapamet_system, used by the worker and by sign-in. */
  readonly systemUrl: string;
  readonly maxConnections?: number;
}

/**
 * The only two ways to reach the data. There is no third: neither the client nor its connections
 * leave this package.
 */
export interface Database {
  /** Runs the work as this person. Tables show only what their policies allow that person. */
  readonly withViewer: <T>(
    viewer: Viewer,
    work: (tx: ViewerTransaction) => Promise<T>,
  ) => Promise<T>;
  /**
   * Runs the work as the system. The reason goes to the audit log first, also if the work fails.
   * After five seconds everything is undone, so that nobody waits for long. Work that nobody waits
   * for may ask for more.
   */
  readonly withSystem: <T>(
    reason: string,
    work: (tx: SystemTransaction) => Promise<T>,
    limit?: { readonly milliseconds: number },
  ) => Promise<T>;
  /** What the API needs to know about requests, before and after it answers them. */
  readonly requests: RequestLedger;
  /** Tells who signed in with what a request carries. */
  readonly sessions: Sessions;
  /** What the worker needs to pass events on. */
  readonly deliveries: Deliveries;
  readonly close: () => Promise<void>;
}

type RawSql = '$queryRaw' | '$queryRawUnsafe' | '$executeRaw' | '$executeRawUnsafe';
type Transaction = Omit<Prisma.TransactionClient, RawSql>;

/** The two kinds are different types, so work written for the system cannot run for a person. */
export type ViewerTransaction = Transaction & { readonly runsAs?: 'viewer' };
export type SystemTransaction = Transaction & { readonly runsAs?: 'system' };

export function openDatabase({ appUrl, systemUrl, maxConnections }: DatabaseOptions): Database {
  const connect = (connectionString: string) =>
    new PrismaClient({
      adapter: new PrismaPg({ connectionString, ...(maxConnections && { max: maxConnections }) }),
    });
  const app = connect(appUrl);
  const system = connect(systemUrl);

  const withViewer: Database['withViewer'] = (viewer, work) => {
    const setting = viewer.kind === 'member' ? memberId(viewer) : '';
    return measured('database', () =>
      app.$transaction(async (tx) => {
        // "true" limits the setting to this transaction. The connection is reused for someone else.
        await tx.$executeRaw`SELECT set_config('app.user_id', ${setting}, true)`;
        return work(tx);
      }),
    );
  };

  return {
    withViewer,
    requests: openLedger(app, withViewer),
    sessions: openSessions(app),
    deliveries: openDeliveries(system),
    withSystem: async (reason, work, { milliseconds } = { milliseconds: 5000 }) => {
      if (reason.trim() === '') throw new Error('Work by the system needs a reason.');
      return measured('database', async () => {
        await system.auditEntry.create({ data: { action: 'system.work', reason } });
        return system.$transaction(work, { timeout: milliseconds });
      });
    },
    close: async () => {
      await Promise.all([app.$disconnect(), system.$disconnect()]);
    },
  };
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;

/** An empty id would turn a member into nobody without a word, so anything odd is refused. */
function memberId({ id }: Member): string {
  if (!UUID.test(id)) throw new Error('A member id must be a UUID.');
  return id;
}
