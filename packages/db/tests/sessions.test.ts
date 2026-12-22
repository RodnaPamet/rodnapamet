import { createHash, randomUUID } from 'node:crypto';
import { VISITOR, type Member } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { emit } from '../src/index.ts';
import { PLANTERS } from './planters.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const START = new Date('2027-03-01T08:00:00Z');
const HOUR = 3600;
const DAY = 24 * HOUR;
const after = (seconds: number) => new Date(START.getTime() + seconds * 1000);
const hashOf = (token: string) => createHash('sha256').update(token).digest();

async function join(db: TestDatabase): Promise<Member> {
  const member = newMember();
  await PLANTERS['member']?.(db, member);
  return member;
}

/** Signs in for ten days without use and thirty in all. */
async function signIn(db: TestDatabase, { id: memberId }: Member, token: string) {
  const id = randomUUID();
  const session = {
    id,
    memberId,
    tokenHash: hashOf(token),
    kind: 'web' as const,
    device: 'Firefox, Windows',
    createdAt: START,
    lastUsedAt: START,
    idleSeconds: 10 * DAY,
    expiresAt: after(10 * DAY),
    endsAt: after(30 * DAY),
  };
  await db.withSystem('Test', (tx) => tx.session.createMany({ data: session }));
  return id;
}

describe('a session', () => {
  it('tells whose it is, only to whoever has its token', async () => {
    const db = await testDatabase();
    const ana = await join(db);
    const session = await signIn(db, ana, 'ana');
    await signIn(db, await join(db), 'boris');
    expect(await db.sessions.use(hashOf('ana'), START)).toMatchObject({ member: ana, session });
    expect(await db.sessions.use(hashOf('other'), START)).toBeUndefined();
  });

  it('lasts for as long as it is used, up to its end', async () => {
    const db = await testDatabase();
    await signIn(db, await join(db), 'ana');
    const worksAfter = async (days: number) =>
      (await db.sessions.use(hashOf('ana'), after(days * DAY))) !== undefined;
    expect(await worksAfter(9)).toBe(true);
    expect(await worksAfter(18)).toBe(true);
    expect(await worksAfter(27)).toBe(true);
    expect(await worksAfter(29.9)).toBe(true);
    expect(await worksAfter(30)).toBe(false);
  });

  it('ends when nobody uses it', async () => {
    const db = await testDatabase();
    await signIn(db, await join(db), 'ana');
    expect(await db.sessions.use(hashOf('ana'), after(10 * DAY))).toBeUndefined();
  });

  it('is written down again at most once an hour', async () => {
    const db = await testDatabase();
    await signIn(db, await join(db), 'ana');
    const lastUsedAfterUse = async (seconds: number) => {
      await db.sessions.use(hashOf('ana'), after(seconds));
      return (await db.admin.query<{ last_used_at: Date }>('SELECT last_used_at FROM session'))
        .rows[0]?.last_used_at;
    };
    expect(await lastUsedAfterUse(HOUR)).toEqual(START);
    expect(await lastUsedAfterUse(HOUR + 1)).toEqual(after(HOUR + 1));
  });
});

describe('members', () => {
  it('see and end their own sessions and no others', async () => {
    const db = await testDatabase();
    const ana = await join(db);
    const boris = await join(db);
    const mine = await signIn(db, ana, 'ana');
    const other = await signIn(db, boris, 'boris');
    const seen = await db.withViewer(ana, (tx) => tx.session.findMany({ select: { id: true } }));
    expect(seen).toEqual([{ id: mine }]);
    const end = (id: string) =>
      db.withViewer(ana, (tx) => tx.session.deleteMany({ where: { id } }));
    expect((await end(other)).count).toBe(0);
    expect((await end(mine)).count).toBe(1);
    expect(await db.sessions.use(hashOf('ana'), START)).toBeUndefined();
    expect(await db.sessions.use(hashOf('boris'), START)).toBeDefined();
  });

  it('see with what they sign in, and nobody else’s', async () => {
    const db = await testDatabase();
    const [ana, boris] = [await join(db), await join(db)];
    await db.admin.query(
      `INSERT INTO password (member_id, hash, changed_at) SELECT id, '$test$', now() FROM member`,
    );
    const seenBy = (member: Member) =>
      db.withViewer(member, async (tx) => ({
        members: await tx.member.findMany({ select: { id: true } }),
        passwords: await tx.password.findMany({ select: { memberId: true } }),
      }));

    for (const { id, ...rest } of [ana, boris]) {
      expect(await seenBy({ id, ...rest })).toEqual({
        members: [{ id }],
        passwords: [{ memberId: id }],
      });
    }
  });

  it.each([
    ['what stands for the token', 'SELECT token_hash FROM session'],
    ['when somebody joined', 'SELECT created_at FROM member'],
    ['passwords', 'SELECT hash FROM password'],
    ['who asked to add something', 'SELECT id FROM contact_code'],
    ['the secret of an app', 'SELECT secret FROM authenticator'],
    ['recovery codes', 'SELECT hash FROM recovery_code'],
    ['what a passkey is known by', 'SELECT credential FROM passkey'],
    ['with what a passkey is checked', 'SELECT public_key FROM passkey'],
    ['who still owes the second step', 'SELECT id FROM half_session'],
    ['of what we have told somebody', 'SELECT id FROM account_notice'],
    ['how to take an account back', 'SELECT id FROM former_contact'],
    ['who asked for a letter', 'SELECT id FROM address_proof'],
    ['who asked for a code', 'SELECT id FROM phone_code'],
    ['who comes with which profile', 'SELECT member_id FROM outside_identity'],
    ['who has to prove the address in a profile', 'SELECT id FROM identity_code'],
  ])('can not see %s', async (_, sql) => {
    const db = await testDatabase();
    await expect(db.as('rodnapamet_app', newMember().id, sql)).rejects.toThrow('permission denied');
  });
});

describe('an address that a member adds', () => {
  const wish = (memberId: string) => ({
    id: randomUUID(),
    createdAt: START,
    memberId,
    email: 'other@example.org',
  });
  const ask = (db: TestDatabase, member: Member, data: ReturnType<typeof wish>) =>
    db.withViewer(member, (tx) => tx.contactCode.createMany({ data }));

  it('is written down by the member alone', async () => {
    const db = await testDatabase();
    const [ana, boris] = [await join(db), await join(db)];

    expect((await ask(db, ana, wish(ana.id))).count).toBe(1);
    await expect(ask(db, ana, wish(boris.id))).rejects.toThrow('row-level security');
  });

  it('can not be written down as one that has had its letter', async () => {
    const db = await testDatabase();
    const ana = await join(db);
    const sent = { ...wish(ana.id), sentAt: START };

    await expect(ask(db, ana, sent)).rejects.toThrow('permission denied');
  });

  it('is either an address or a telephone', async () => {
    const db = await testDatabase();
    const ana = await join(db);
    const both = { ...wish(ana.id), phone: '+359881234567' };

    await expect(ask(db, ana, both)).rejects.toThrow('contact_code_is_about_one');
  });
});

describe('an address that somebody says is theirs', () => {
  const proof = () => ({
    id: randomUUID(),
    purpose: 'new_password' as const,
    email: 'ana@example.org',
    language: 'bg' as const,
  });

  it('is written down by a visitor, together with the event for the letter', async () => {
    const db = await testDatabase();
    const data = proof();
    await db.withViewer(VISITOR, async (tx) => {
      await tx.addressProof.createMany({ data });
      await emit(tx, { name: 'address_proof.asked', about: data.id });
    });
    const { rows } = await db.admin.query('SELECT email, answered_at FROM address_proof');
    expect(rows).toEqual([{ email: data.email, answered_at: null }]);
  });

  it('can not be written down as one that has had its letter', async () => {
    const db = await testDatabase();
    const data = { ...proof(), answeredAt: START };
    await expect(
      db.withViewer(VISITOR, (tx) => tx.addressProof.createMany({ data })),
    ).rejects.toThrow('permission denied');
  });

  it('is all that a visitor may announce, besides a telephone and a message to us', async () => {
    const db = await testDatabase();
    await expect(
      db.withViewer(VISITOR, (tx) => emit(tx, { name: 'password.changed', about: randomUUID() })),
    ).rejects.toThrow('row-level security');
  });

  it('is used by the system, which cannot make it stand for another address', async () => {
    const db = await testDatabase();
    await db.withViewer(VISITOR, (tx) => tx.addressProof.createMany({ data: proof() }));
    await expect(
      db.withSystem('Test', (tx) =>
        tx.addressProof.updateMany({ data: { email: 'boris@example.org' } }),
      ),
    ).rejects.toThrow('permission denied');
  });
});

describe('a telephone that somebody says is theirs', () => {
  const code = () => ({ id: randomUUID(), phone: '+359881234567', language: 'bg' as const });

  it('is written down by a visitor, together with the event for the message', async () => {
    const db = await testDatabase();
    const data = code();
    await db.withViewer(VISITOR, async (tx) => {
      await tx.phoneCode.createMany({ data });
      await emit(tx, { name: 'phone_code.asked', about: data.id });
    });
    const { rows } = await db.admin.query('SELECT phone, sent_at, tries FROM phone_code');
    expect(rows).toEqual([{ phone: data.phone, sent_at: null, tries: 0 }]);
  });

  it('can not be written down with more tries than others have', async () => {
    const db = await testDatabase();
    const data = { ...code(), tries: -100 };
    await expect(db.withViewer(VISITOR, (tx) => tx.phoneCode.createMany({ data }))).rejects.toThrow(
      'row-level security',
    );
  });

  it('is used by the system, which cannot make it stand for another telephone', async () => {
    const db = await testDatabase();
    await db.withViewer(VISITOR, (tx) => tx.phoneCode.createMany({ data: code() }));
    await expect(
      db.withSystem('Test', (tx) => tx.phoneCode.updateMany({ data: { phone: '+359887654321' } })),
    ).rejects.toThrow('permission denied');
  });
});

describe('a profile at a provider', () => {
  const profile = (memberId: string) =>
    ({ provider: 'google', subject: '1', memberId, createdAt: START }) as const;
  const newCode = () =>
    ({
      id: randomUUID(),
      createdAt: START,
      provider: 'google',
      subject: '1',
      email: 'ana@example.org',
      language: 'bg',
    }) as const;

  it('belongs to one member', async () => {
    const db = await testDatabase();
    const [ana, boris] = [await join(db), await join(db)];
    const give = ({ id }: Member) =>
      db.withSystem('Test', (tx) => tx.outsideIdentity.createMany({ data: profile(id) }));
    await give(ana);
    await expect(give(boris)).rejects.toThrow('Unique constraint');
  });

  it('is never given to somebody by the part of the site that answers people', async () => {
    const db = await testDatabase();
    const ana = await join(db);
    await expect(
      db.withViewer(ana, (tx) => tx.outsideIdentity.createMany({ data: profile(ana.id) })),
    ).rejects.toThrow('permission denied');
    await expect(
      db.withViewer(VISITOR, (tx) => tx.identityCode.createMany({ data: newCode() })),
    ).rejects.toThrow('permission denied');
  });

  it('is never moved to another member or address', async () => {
    const db = await testDatabase();
    const [ana, boris] = [await join(db), await join(db)];
    await db.withSystem('Test', async (tx) => {
      await tx.outsideIdentity.createMany({ data: profile(ana.id) });
      await tx.identityCode.createMany({ data: newCode() });
    });
    await expect(
      db.withSystem('Test', (tx) =>
        tx.outsideIdentity.updateMany({ data: { memberId: boris.id } }),
      ),
    ).rejects.toThrow('permission denied');
    await expect(
      db.withSystem('Test', (tx) => tx.identityCode.updateMany({ data: { subject: '2' } })),
    ).rejects.toThrow('permission denied');
  });
});

describe('the database refuses', () => {
  const ID = randomUUID();
  it.each([
    ['two ways to write one address', `INSERT INTO member VALUES ('${ID}', now(), 'A@b.c', 'bg')`],
    ['a password as it was typed', `INSERT INTO password VALUES ('${ID}', 'secret', now())`],
    [
      'a token as it is',
      `INSERT INTO session VALUES ('${ID}', '${ID}', 'token', 'web', '', now(), now(), 1, now(), now())`,
    ],
    [
      'a new account without a password',
      `INSERT INTO address_proof VALUES ('${ID}', now(), 'new_account', 'a@b.c', NULL, 'bg')`,
    ],
    [
      'a number that works only in one country',
      `INSERT INTO phone_code VALUES ('${ID}', now(), '0881234567', 'bg')`,
    ],
    [
      'two ways to write one number',
      `INSERT INTO member VALUES ('${ID}', now(), NULL, 'bg', '+359 88 123 4567')`,
    ],
    [
      'an account into which nobody can get',
      `INSERT INTO member VALUES ('${ID}', now(), NULL, 'bg', NULL)`,
    ],
  ])('%s', async (_, sql) => {
    const db = await testDatabase();
    await expect(db.admin.query(sql)).rejects.toThrow('check constraint');
  });
});
