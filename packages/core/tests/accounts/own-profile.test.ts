import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { changeName, fillInProfile, profileOf, sessionsOf } from '../../src/accounts/index.ts';
import { allowancesOf } from '../../src/allowances.ts';
import { accounts, count, DAY } from './tools.ts';

const FILLED_IN = { outcome: 'filled_in', leavesAt: null };

/** Ana has just signed up. It is 1 March 2027. */
async function ana() {
  const all = await accounts();
  const signedIn = await all.signedIn(await all.join());
  const about = (name: string, bornOn: string) =>
    fillInProfile(signedIn.member, { name, bornOn }, all.tools);
  const profile = async () => (await profileOf(signedIn, all.tools)).profile;
  return { ...all, ...signedIn, her: signedIn, about, profile };
}

describe('the profile', () => {
  it('is empty at first, and tells where it is open', async () => {
    const { tools, her } = await ana();
    expect(await profileOf(her, tools)).toEqual({
      profile: null,
      sessions: await sessionsOf(her, tools),
      leavesAt: null,
      suspension: null,
      broughtOver: null,
    });
  });

  it('keeps the name, and nothing about the age of whoever is grown up', async () => {
    const { about, profile, database } = await ana();
    expect(await about('Ана', '1960-05-24')).toEqual(FILLED_IN);
    expect(await profile()).toEqual({ name: 'Ана', grownUpOn: null });
    const { rows } = await database.admin.query('SELECT grown_up_on FROM profile');
    expect(rows).toEqual([{ grown_up_on: null }]);
  });

  it('keeps of a young member the day on which they grow up, and no longer than that', async () => {
    const { about, profile, clock } = await ana();
    const today = clock.now();
    const inTwoDays = new Date(today.getTime() + 2 * DAY).toISOString().slice(0, 10);
    const bornOn = `${String(Number(inTwoDays.slice(0, 4)) - 18)}${inTwoDays.slice(4)}`;
    expect(await about('Ана', bornOn)).toEqual(FILLED_IN);
    expect(await profile()).toEqual({ name: 'Ана', grownUpOn: inTwoDays });
    clock.advance(2 * DAY);
    expect(await profile()).toEqual({ name: 'Ана', grownUpOn: null });
  });

  it.each(['1850-01-01', '2100-01-01'])('does not take %s for a birthday', async (bornOn) => {
    const { about, profile } = await ana();
    await expect(about('Ана', bornOn)).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.bornOn'] },
    });
    expect(await profile()).toBeNull();
  });
});

describe('somebody under 14', () => {
  it('keeps nothing with us, not even the account', async () => {
    const { about, database, whoHas, join } = await ana();
    const boris = await join('boris@example.org');
    expect(await about('Ана', '2015-01-01')).toEqual({ outcome: 'too_young', leavesAt: null });
    for (const table of ['member', 'session', 'password'] as const) {
      expect(await count(database, table), table).toBe(1);
    }
    expect(await whoHas(boris)).toBeDefined();
  });

  it('can sign up again when they made a mistake', async () => {
    const { about, join } = await ana();
    await about('Ана', '2015-01-01');
    expect(await join()).toHaveProperty('token');
  });
});

describe('somebody from the old site', () => {
  /** Ana's account has come from there. She was called so. */
  const old = async (...names: (string | null)[]) => {
    const all = await ana();
    for (const [at, name] of names.entries()) {
      await all.database.admin.query(
        'INSERT INTO old_account (id, member_id, name) VALUES ($1, $2, $3)',
        [`00000000-0000-8000-8000-00000000000${at}`, all.member.id, name],
      );
    }
    const page = async () => profileOf(all.her, all.tools);
    return { ...all, page };
  };

  it('is told so until they have a profile, with the name that they had there', async () => {
    const { page, about, database } = await old(null, 'Ана', 'Ани');
    expect(await page()).toMatchObject({ profile: null, broughtOver: { name: 'Ана' } });
    await about('Ана Иванова', '1960-05-24');
    expect(await page()).toMatchObject({ profile: { name: 'Ана Иванова' }, broughtOver: null });
    // From now on only one name of hers is here.
    const { rows } = await database.admin.query('SELECT DISTINCT name FROM old_account');
    expect(rows).toEqual([{ name: null }]);
  });

  it('is told so also when we could not bring the name', async () => {
    const { page } = await old(null);
    expect(await page()).toMatchObject({ broughtOver: { name: null } });
  });

  it('leaves in two weeks if they are under 14, and can put a wrong year right', async () => {
    const { page, about, database } = await old('Ана');
    const answer = await about('Ана', '2015-01-01');
    const { leavesAt, broughtOver, profile } = await page();
    expect(answer).toEqual({ outcome: 'too_young', leavesAt });
    expect({ leavesAt, broughtOver, profile }).toEqual({
      leavesAt: '2027-03-15T08:00:00.000Z',
      broughtOver: { name: 'Ана' },
      profile: null,
    });
    // Saying it again changes nothing.
    expect(await about('Ана', '2015-01-01')).toEqual(answer);
    expect(await count(database, 'departure')).toBe(1);
    expect(await about('Ана', '1960-05-24')).toEqual(FILLED_IN);
    expect(await page()).toMatchObject({ profile: { name: 'Ана' }, leavesAt });
  });
});

describe('telling us a second time', () => {
  it('changes the name, but never the age', async () => {
    const { about, profile } = await ana();
    await about('Ана', '2010-06-01');
    for (const bornOn of ['1960-05-24', '2015-01-01']) {
      expect(await about(`Ана ${bornOn}`, bornOn)).toEqual(FILLED_IN);
      expect(await profile()).toEqual({ name: `Ана ${bornOn}`, grownUpOn: '2028-06-01' });
    }
  });

  it('at the same moment leaves one profile or none, and never half of one', async () => {
    const { about, database } = await ana();
    const answers = await Promise.allSettled([
      about('Ана', '1960-05-24'),
      about('Ана', '2015-01-01'),
    ]);
    const [members, profiles] = [await count(database, 'member'), await count(database, 'profile')];
    expect(profiles).toBe(members);
    // Whoever comes second finds a profile, or nobody.
    expect(answers.filter(({ status }) => status === 'rejected')).toHaveLength(1 - members);
  });

  it('is of no use to somebody who is no longer there', async () => {
    const { tools } = await ana();
    const nobody = { kind: 'member', id: randomUUID() } as const;
    const filledIn = fillInProfile(nobody, { name: 'Ана', bornOn: '1960-05-24' }, tools);
    await expect(filledIn).rejects.toMatchObject({ code: 'unauthenticated' });
  });
});

describe('changing the name', () => {
  it('changes it, for this member alone', async () => {
    const all = await ana();
    const boris = await all.signedIn(await all.join('boris@example.org'));
    await all.about('Ана', '1960-05-24');
    await fillInProfile(boris.member, { name: 'Борис', bornOn: '1960-05-24' }, all.tools);
    await changeName(all.member, 'Ани', all.tools);
    expect(await all.profile()).toMatchObject({ name: 'Ани' });
    expect((await profileOf(boris, all.tools)).profile).toMatchObject({ name: 'Борис' });
  });

  it('needs a profile', async () => {
    const { tools, member } = await ana();
    await expect(changeName(member, 'Ани', tools)).rejects.toMatchObject({ code: 'not_found' });
  });
});

it('gives each member what everybody has, and more to whom we gave more', async () => {
  const { tools, member, clock, database } = await ana();
  const now = clock.now();
  const allowances = () =>
    tools.database.withViewer(member, (tx) => allowancesOf(tx, member.id, clock.now()));
  expect(await allowances()).toEqual({ trees: 5, gigabytes: 20 });
  const until = new Date(now.getTime() + DAY);
  await database.withSystem('Test', (tx) =>
    tx.extraAllowance.createMany({
      data: [
        { id: randomUUID(), memberId: member.id, kind: 'gigabytes', amount: 200, grantedAt: now },
        { id: randomUUID(), memberId: member.id, kind: 'trees', amount: 9, grantedAt: now, until },
      ],
    }),
  );
  expect(await allowances()).toEqual({ trees: 9, gigabytes: 200 });
  clock.advance(DAY);
  expect(await allowances()).toEqual({ trees: 5, gigabytes: 200 });
});
