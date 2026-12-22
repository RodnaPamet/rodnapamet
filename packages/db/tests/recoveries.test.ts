import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../src/index.ts';
import { testDatabase } from './setup/database.ts';

const DAY = 24 * 60 * 60 * 1000;
const OPENED = new Date('2026-12-01T09:00:00Z');
const after = (days: number) => new Date(OPENED.getTime() + days * DAY);

const [ANA, IVA, PETAR] = [randomUUID(), randomUUID(), randomUUID()] as const;
let db: Database;

beforeEach(async () => {
  db = await testDatabase();
  await db.withSystem('Prepare a test', (tx) =>
    tx.member.createMany({
      data: [ANA, IVA, PETAR].map((id) => ({
        ...{ id, createdAt: OPENED, language: 'bg' },
        email: `${id}@example.org`,
      })),
    }),
  );
});

type Changes = Partial<
  Record<'objectedAt' | 'approvedAt' | 'finishedAt' | 'droppedAt', Date> &
    Record<'approvedBy' | 'finishedBy' | 'droppedBy', string>
> & { readonly approvedCheck?: 'seen' };

const BY_PETAR: Changes = { approvedAt: after(1), approvedBy: PETAR, approvedCheck: 'seen' };

/** Iva opens a recovery of Ana's account, something happens to it, and then it is gone again. */
async function afterThat(changes: Changes, { memberId = ANA, email = 'new@example.org' } = {}) {
  const id = randomUUID();
  const undone = new Error('Undone');
  const work = db.withSystem('Test', async (tx) => {
    await tx.accountRecovery.createMany({
      data: { id, memberId, email, openedAt: OPENED, openedBy: IVA, openedCheck: 'seen' },
    });
    await tx.accountRecovery.updateMany({ where: { id }, data: changes });
    throw undone;
  });
  const problem = await work.catch((error: unknown) => error);
  if (problem === undone) return 'possible';
  return /account_recovery_\w+/u.exec(String(problem))?.[0] ?? String(problem);
}

describe('whatever our code does, an account goes to somebody else', () => {
  it('after two people have agreed and a week has passed', async () => {
    const finished = { ...BY_PETAR, finishedAt: after(8), finishedBy: IVA };
    expect(await afterThat(finished)).toBe('possible');
  });

  it.each<[string, Changes, string]>([
    [
      'if the same person opens and approves',
      { ...BY_PETAR, approvedBy: IVA },
      'account_recovery_needs_two_people',
    ],
    [
      'if nobody has approved',
      { finishedAt: after(30), finishedBy: IVA },
      'account_recovery_waits_a_week',
    ],
    [
      'a second before the week is over',
      { ...BY_PETAR, finishedAt: new Date(after(8).getTime() - 1000), finishedBy: IVA },
      'account_recovery_waits_a_week',
    ],
    [
      'if the member has said no since',
      { ...BY_PETAR, objectedAt: after(3), finishedAt: after(8), finishedBy: IVA },
      'account_recovery_waits_a_week',
    ],
    [
      'if the approval does not say who gave it',
      { approvedAt: after(1) },
      'account_recovery_is_approved_by_somebody',
    ],
    [
      'if nobody answers for the end',
      { ...BY_PETAR, finishedAt: after(8) },
      'account_recovery_is_finished_by_somebody',
    ],
    [
      'if it was dropped',
      { ...BY_PETAR, finishedAt: after(8), finishedBy: IVA, droppedAt: after(8), droppedBy: IVA },
      'account_recovery_ends_once',
    ],
  ])('but never %s', async (_, changes, reason) => {
    expect(await afterThat(changes)).toBe(reason);
  });

  it('if the week began again after the member said no', async () => {
    const again: Changes = { ...BY_PETAR, objectedAt: after(3), approvedAt: after(4) };
    expect(await afterThat({ ...again, finishedAt: after(11), finishedBy: IVA })).toBe('possible');
    expect(await afterThat({ ...again, finishedAt: after(10), finishedBy: IVA })).toBe(
      'account_recovery_waits_a_week',
    );
  });

  it('and nobody of the team decides about their own', async () => {
    const own = 'account_recovery_is_not_ones_own';
    expect(await afterThat({}, { memberId: IVA })).toBe(own);
    expect(await afterThat(BY_PETAR, { memberId: PETAR })).toBe(own);
    const byAna = { ...BY_PETAR, finishedAt: after(8), finishedBy: ANA };
    expect(await afterThat(byAna)).toBe(own);
  });
});

describe('a recovery', () => {
  const open = (email: string, more = {}) => ({
    id: randomUUID(),
    memberId: ANA,
    email,
    openedAt: OPENED,
    openedBy: IVA,
    openedCheck: 'seen' as const,
    ...more,
  });

  it('is the only one for its account', async () => {
    const two = db.withSystem('Test', async (tx) => {
      await tx.accountRecovery.createMany({ data: open('one@example.org') });
      await tx.accountRecovery.createMany({ data: open('two@example.org') });
    });
    await expect(two).rejects.toMatchObject({ code: 'P2002' });
  });

  it('can not begin approved', async () => {
    const approved = db.withSystem('Test', (tx) =>
      tx.accountRecovery.createMany({ data: open('one@example.org', BY_PETAR) }),
    );
    await expect(approved).rejects.toThrow(/permission denied/u);
  });

  it('keeps who opened it and where it leads', async () => {
    const { id, ...row } = open('one@example.org');
    await db.withSystem('Test', (tx) => tx.accountRecovery.createMany({ data: { id, ...row } }));
    for (const data of [{ openedBy: PETAR }, { email: 'two@example.org' }]) {
      const changed = db.withSystem('Test', (tx) =>
        tx.accountRecovery.updateMany({ where: { id }, data }),
      );
      await expect(changed).rejects.toThrow(/permission denied/u);
    }
  });
});
