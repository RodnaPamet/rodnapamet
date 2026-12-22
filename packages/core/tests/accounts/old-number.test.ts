import { NUMBER_DAYS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { fillInProfile, removeContact, signInWithCode } from '../../src/accounts/index.ts';
import { MOST_NAMES, MOST_TRIES } from '../../src/accounts/phone-code.ts';
import { accounts, BROWSER, count, DAY, EMAIL, NUMBER, PHONE, SITE } from './tools.ts';

const WHOSE = { code: 'bad_request', details: { fields: ['body.isMine'] } };
const NAME = { code: 'bad_request', details: { fields: ['body.name'] } };
const LONG = NUMBER_DAYS * DAY + 1;

/** Somebody reads a code on a telephone whose number has long been with an account. */
async function longAfter(how: 'withAddress' | 'withoutAddress') {
  const all = await accounts();
  if (how === 'withAddress') await all.change(await all.join(), { phone: NUMBER });
  else await all.enterByPhone();
  await all.notices();
  all.clock.advance(LONG);
  const code = await all.wishCode();
  const answer = (isMine?: boolean) =>
    signInWithCode({ ...code, ...(isMine !== undefined && { isMine }) }, PHONE, all.tools);
  return { ...all, answer };
}

describe('a number to which no code has gone for long', () => {
  it('may have gone to somebody else, so we ask, and the code still works for the answer', async () => {
    const { answer, contacts } = await longAfter('withoutAddress');
    await expect(answer()).rejects.toMatchObject(WHOSE);

    expect(await contacts((await answer(true)).session)).toEqual({ email: null, phone: NUMBER });
  });

  it('is asked about only then, and each code counts', async () => {
    const { enterByPhone, clock, database } = await accounts();
    for (let time = 0; time < 3; time += 1) {
      await enterByPhone();
      clock.advance(LONG - 1);
    }
    await enterByPhone();

    expect(await count(database, 'member')).toBe(1);
  });

  it('gives no more tries than any other', async () => {
    const { answer } = await longAfter('withoutAddress');
    for (let time = 0; time < MOST_TRIES; time += 1) {
      await expect(answer()).rejects.toMatchObject(WHOSE);
    }
    await expect(answer(true)).rejects.toMatchObject({ code: 'not_found' });
  });
});

/** Ana has a profile with a name, and nothing but her telephone to sign in with. */
async function anaLongAfter() {
  const all = await accounts();
  const { member } = await all.signedIn(await all.enterByPhone());
  await fillInProfile(member, { name: 'Ана Петрова', bornOn: '1950-05-24' }, all.tools);
  const say = async (name?: string) =>
    signInWithCode({ ...(await all.wishCode()), isMine: true, name }, PHONE, all.tools);
  const idOf = async ({ session }: Awaited<ReturnType<typeof say>>) =>
    (await all.signedIn(session)).member.id;
  const guess = async (times: number) => {
    for (let time = 0; time < times; time += 1) {
      await expect(say('Мария')).rejects.toMatchObject(NAME);
    }
  };
  all.clock.advance(LONG);
  return { ...all, ana: member.id, say, idOf, guess };
}

describe('whoever says that the account is theirs', () => {
  it('tells us the name in the profile, if there is no address to sign in with', async () => {
    const { ana, wishCode, idOf, tools } = await anaLongAfter();
    const code = await wishCode();
    await expect(signInWithCode(code, PHONE, tools)).rejects.toMatchObject(WHOSE);
    const mine = { ...code, isMine: true };
    await expect(signInWithCode(mine, PHONE, tools)).rejects.toMatchObject(NAME);
    const other = { ...mine, name: 'Ана' };
    await expect(signInWithCode(other, PHONE, tools)).rejects.toMatchObject(NAME);

    const right = { ...mine, name: 'петрова ана' };
    expect(await idOf(await signInWithCode(right, PHONE, tools))).toBe(ana);
  });

  it('can guess a few times at most, with however many codes', async () => {
    const { ana, say, idOf, guess, clock } = await anaLongAfter();
    await guess(MOST_NAMES - 1);
    expect(await idOf(await say('Ана Петрова'))).toBe(ana);

    clock.advance(LONG);
    await guess(MOST_NAMES);
    for (const name of [undefined, 'Мария', 'Ана Петрова']) {
      await expect(say(name)).rejects.toMatchObject({ code: 'rate_limited' });
    }
  });

  it('can not guess more often by asking at the same moment', async () => {
    const { say, wishCode, tools } = await anaLongAfter();
    const codes = [await wishCode(), await wishCode()];
    const names = ['Мария', 'Елена', 'Иванка', 'Радка', 'Пенка'];
    const asked = codes.flatMap((code) =>
      names.map((name) => signInWithCode({ ...code, isMine: true, name }, PHONE, tools)),
    );
    const answers = await Promise.allSettled(asked);
    expect(answers.filter(({ status }) => status === 'fulfilled')).toEqual([]);
    await expect(say('Ана Петрова')).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('is not asked for a name while the number is known, and nothing is counted', async () => {
    const { ana, say, idOf, database, clock } = await anaLongAfter();
    await say('Ана Петрова');
    clock.advance(DAY);
    expect(await idOf(await say('Мария'))).toBe(ana);
    const { rows } = await database.admin.query('SELECT wrong_names FROM member');
    expect(rows).toEqual([{ wrong_names: 0 }]);
  });

  it('signs in with its address first, and then the number counts again', async () => {
    const { answer, enter, change, contacts, enterByPhone, notices } =
      await longAfter('withAddress');
    await expect(answer(true)).rejects.toMatchObject({ code: 'sign_in_again' });

    await change(await enter(), { phone: NUMBER });
    expect(await notices()).toEqual({ letters: [], messages: [] });
    expect(await contacts(await enterByPhone())).toEqual({ email: EMAIL, phone: NUMBER });
  });
});

describe('whoever says that the account is not theirs', () => {
  it('gets a new one, and the member hears of it in a letter', async () => {
    const { answer, contacts, enter, notices, post } = await longAfter('withAddress');
    const { session } = await answer(false);

    expect(await contacts(session)).toEqual({ email: null, phone: NUMBER });
    expect(await contacts(await enter())).toEqual({ email: EMAIL, phone: null });
    // A text message would reach the new owner of the number.
    expect(await notices()).toEqual({
      letters: [{ to: EMAIL, subject: bg.account.numberGone.subject }],
      messages: [],
    });
    expect(post.letters.at(-1)?.text).toContain(`\n${SITE}/\n`);
  });

  it('keeps the number when the member chooses a new password', async () => {
    const { answer, contacts, takeBack, enterByPhone } = await longAfter('withAddress');
    const { session } = await answer(false);
    await takeBack();

    expect(await contacts(await enterByPhone(NUMBER, BROWSER))).toEqual(await contacts(session));
  });

  it('gets none in place of an account into which nobody else would come any more', async () => {
    const { answer, database } = await longAfter('withoutAddress');
    await expect(answer(false)).rejects.toMatchObject(WHOSE);

    expect(await count(database, 'member')).toBe(1);
  });

  it('waits while the member can still take the account back', async () => {
    const { answer, change, enter } = await longAfter('withAddress');
    await change(await enter(), { email: 'ana.nova@example.org' });

    await expect(answer(false)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('is not believed when the last code has just come', async () => {
    const { enterByPhone, wishCode, contacts, tools } = await accounts();
    const first = await contacts(await enterByPhone());
    const { session } = await signInWithCode(
      { ...(await wishCode()), isMine: false },
      PHONE,
      tools,
    );

    expect(await contacts(session)).toEqual(first);
  });
});

it('counts from its removal when a member gets it back with the account', async () => {
  const { join, enter, change, signedIn, takeBack, contacts, enterByPhone, clock, tools } =
    await accounts();
  await change(await join(), { phone: NUMBER });
  clock.advance(LONG);
  await removeContact(await signedIn(await enter()), 'phone', tools);
  await takeBack();
  clock.advance(LONG - 1);

  expect(await contacts(await enterByPhone())).toEqual({ email: EMAIL, phone: NUMBER });
});
