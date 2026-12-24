import { randomBytes, randomUUID } from 'node:crypto';
import type { DataRequest } from '@rodnapamet/contracts';
import { newMember } from '@rodnapamet/db/testing';
import { requestNumber, VISITOR } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  closeRequest,
  confirmRequest,
  extendRequest,
  receiveRequest,
} from '../src/data-requests/index.ts';
import {
  acknowledgeRequest,
  askToConfirm,
  bringAnswer,
  handOverRequest,
  remindOfRequests,
  tellOfMoreTime,
  type RequestDesk,
} from '../src/data-requests/letters.ts';
import { makeAdmin } from '../src/staff.ts';
import { memoryPost } from '../src/testing/index.ts';
import { accounts, DAY, EMAIL, HOUR, SITE } from './accounts/tools.ts';

const TEAM = 'team@example.org';
const VERA = 'vera@example.org';
/** The test clock starts on 1 March 2027. */
const ONE_MONTH = '2027-04-01';

const request = (changes: Partial<DataRequest> = {}): DataRequest => ({
  id: randomUUID(),
  name: 'Вера Примерова',
  email: VERA,
  language: 'bg',
  subject: 'deceased',
  personName: 'Стоян Примеров',
  wish: 'copy',
  details: 'Той ми беше дядо.\n\nРоден е в {number}.',
  ...changes,
});

/** The team with its mailbox, and Vera, who has no account and asks about her grandfather. */
async function office(asked = request(), unknownAddresses: readonly string[] = []) {
  const all = await accounts();
  const { database, clock } = all;
  const linkSecret = randomBytes(16).toString('hex');
  const post = memoryPost(unknownAddresses);
  const desk: RequestDesk = {
    database,
    post,
    clock,
    linkSecret,
    teamMailbox: TEAM,
    siteUrl: SITE,
  };
  const tools = { ...all.tools, linkSecret };
  const { id } = asked;
  await receiveRequest(VISITOR, asked, tools);

  const token = async () => {
    await askToConfirm(id, desk);
    return (
      post.letters
        .at(-1)
        ?.text.split(/[#\n]/u)
        .find((part) => part.length === 64) ?? ''
    );
  };
  const confirm = async () => confirmRequest(await token(), tools);
  /** The letters since the last look. */
  let seen = 0;
  const news = () => {
    const letters = post.letters.slice(seen);
    seen = post.letters.length;
    return letters;
  };
  const events = async () => {
    const { rows } = await database.admin.query<{ name: string }>(
      "SELECT name FROM outbox WHERE name LIKE 'data_request.%' ORDER BY position",
    );
    return rows.map(({ name }) => name.replace('data_request.', ''));
  };
  const admin = async () => {
    const session = await all.join(EMAIL);
    const { member } = await all.signedIn(session);
    await database.admin.query("INSERT INTO profile (member_id, name) VALUES ($1, 'Име')", [
      member.id,
    ]);
    await all.addApp(session);
    await makeAdmin(EMAIL, all.tools);
    return () => all.signedIn(session);
  };
  return { ...all, tools, desk, post, asked, id, token, confirm, news, events, admin };
}

describe('a request about personal data', () => {
  it('is kept, and the worker hears of it', async () => {
    const { database, asked, events } = await office();
    const { rows } = await database.admin.query(
      'SELECT id, name, email, language, subject, person_name AS "personName", wish, details FROM data_request',
    );
    expect(rows).toEqual([asked]);
    expect(await events()).toEqual(['sent']);
  });

  it('counts once when it is sent again', async () => {
    const { asked, tools, events } = await office();
    await receiveRequest(VISITOR, { ...asked, details: 'Друго' }, tools);
    expect(await events()).toEqual(['sent']);
  });

  it('can come from a member too, about nobody else', async () => {
    const { tools, events } = await office();
    await receiveRequest(newMember(), request({ subject: 'self', personName: undefined }), tools);
    expect(await events()).toEqual(['sent', 'sent']);
  });
});

describe('the letter that asks whether the address is right', () => {
  it.each(['bg', 'en'] as const)('repeats nothing of the request, in "%s"', async (language) => {
    const { desk, id, news, asked } = await office(request({ language }));
    await askToConfirm(id, desk);
    const [letter, ...others] = news();
    expect(others).toEqual([]);
    expect(letter).toMatchObject({ to: VERA, replyTo: TEAM });
    const page = { bg: '/potvardi-iskane', en: '/en/confirm-request' }[language];
    expect(letter?.text).toContain(`${SITE}${page}#`);
    for (const said of [asked.name, 'Стоян', 'дядо', requestNumber(id)]) {
      expect(`${letter?.subject ?? ''}${letter?.text ?? ''}`).not.toContain(said);
    }
  });

  it('is not written once the address is right', async () => {
    const { desk, id, confirm, news } = await office();
    await confirm();
    news();
    await askToConfirm(id, desk);
    expect(news()).toEqual([]);
  });

  it('comes at most five times a day', async () => {
    const { desk, tools, clock, news } = await office();
    const again = async () => {
      const next = request();
      await receiveRequest(VISITOR, next, tools);
      await askToConfirm(next.id, desk);
      return news().length;
    };
    const sent: number[] = [];
    for (let time = 0; time < 5; time += 1) {
      clock.advance(1);
      sent.push(await again());
    }
    expect(sent).toEqual([1, 1, 1, 1, 0]);
    clock.advance(DAY + HOUR);
    expect(await again()).toBe(1);
  });
});

describe('the link in that letter', () => {
  it('gives the request to the team, with a month for the answer', async () => {
    const { confirm, id, clock, events } = await office();
    clock.advance(2 * DAY);
    expect(await confirm()).toEqual({ number: requestNumber(id), answerBy: ONE_MONTH });
    expect(await events()).toEqual(['sent', 'confirmed']);
  });

  it('says the same when it is opened again, even much later', async () => {
    const { token, tools, id, clock, events } = await office();
    const link = await token();
    await confirmRequest(link, tools);
    clock.advance(20 * DAY);
    expect(await confirmRequest(link, tools)).toEqual({
      number: requestNumber(id),
      answerBy: ONE_MONTH,
    });
    expect(await events()).toEqual(['sent', 'confirmed']);
  });

  it('opens a request once when it is pressed twice at the same moment', async () => {
    const { token, tools, events } = await office();
    const link = await token();
    const [first, second] = await Promise.all([
      confirmRequest(link, tools),
      confirmRequest(link, tools),
    ]);
    expect(first).toEqual(second);
    expect(await events()).toEqual(['sent', 'confirmed']);
  });

  it('works for seven days', async () => {
    const { token, tools, clock } = await office();
    const link = await token();
    clock.advance(7 * DAY + 1);
    await expect(confirmRequest(link, tools)).rejects.toMatchObject({ code: 'not_found' });
  });

  it.each([
    ['of another request', (link: string) => `${link.slice(0, -6)}aaaaaa`],
    ['that belongs to nothing', () => 'a'.repeat(64)],
  ])('is worth nothing when it is one %s', async (_, change) => {
    const { token, tools } = await office();
    await expect(confirmRequest(change(await token()), tools)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('is worth nothing once the request is answered', async () => {
    const { token, tools, admin, id } = await office();
    const link = await token();
    await confirmRequest(link, tools);
    const staff = await admin();
    await closeRequest(await staff(), id, { outcome: 'done', text: 'Готово.' }, tools);
    await expect(confirmRequest(link, tools)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('the letters about a confirmed request', () => {
  it('bring it to the team, word for word, and only once', async () => {
    const { desk, id, confirm, news, events, asked } = await office();
    await confirm();
    news();
    await handOverRequest(id, desk);
    await handOverRequest(id, desk);
    const [letter, ...others] = news();
    expect(others).toEqual([]);
    expect(letter).toMatchObject({ to: TEAM, replyTo: VERA });
    expect(letter?.subject).toContain(requestNumber(id));
    for (const said of [asked.name, VERA, 'Стоян Примеров', asked.details, '1 април 2027']) {
      expect(letter?.text).toContain(said);
    }
    expect(await events()).toEqual(['sent', 'confirmed', 'handed_over']);
  });

  it('do not bring one to the team that nobody has confirmed', async () => {
    const { desk, id, news } = await office();
    await handOverRequest(id, desk);
    await acknowledgeRequest(id, desk);
    await handOverRequest(randomUUID(), desk);
    expect(news()).toEqual([]);
  });

  it('are tried again when the mailbox of the team does not take them', async () => {
    const { desk, id, confirm, clock, events } = await office(request(), [TEAM]);
    await confirm();
    await expect(handOverRequest(id, desk)).rejects.toThrow('mailbox of the team');
    clock.advance(25 * DAY);
    await expect(remindOfRequests(desk)).rejects.toThrow('mailbox of the team');
    expect(await events()).toEqual(['sent', 'confirmed']);
  });

  it.each([
    ['bg', '1 април 2027', 'лична карта'],
    ['en', '1 April 2027', 'identity card'],
  ] as const)(
    'tell whoever asked by when they hear from us, in "%s"',
    async (language, day, id) => {
      const all = await office(request({ language, subject: 'self', personName: undefined }));
      await all.confirm();
      all.news();
      await acknowledgeRequest(all.id, all.desk);
      await acknowledgeRequest(all.id, all.desk);
      const [letter] = all.news();
      expect(letter).toMatchObject({ to: VERA, replyTo: TEAM });
      for (const said of [requestNumber(all.id), day, id]) expect(letter?.text).toContain(said);
    },
  );
});

describe('the answer of the team', () => {
  it.each([
    ['done', 'Няма такъв човек при нас.'],
    ['refused', 'Не успяхме да разберем кой пита.'],
  ] as const)('goes to whoever asked: %s', async (outcome, text) => {
    const { desk, id, confirm, admin, tools, news, events, database } = await office();
    await confirm();
    const staff = await admin();
    news();
    await bringAnswer(id, desk);
    expect(news()).toEqual([]);

    await closeRequest(await staff(), id, { outcome, text }, tools);
    await bringAnswer(id, desk);
    await bringAnswer(id, desk);
    const [letter, ...others] = news();
    expect(others).toEqual([]);
    expect(letter).toMatchObject({ to: VERA, replyTo: TEAM });
    for (const said of [requestNumber(id), text, 'https://cpdp.bg']) {
      expect(letter?.text).toContain(said);
    }
    expect(await events()).toEqual(['sent', 'confirmed', 'closed']);
    const { rows } = await database.admin.query('SELECT closed_by, outcome FROM data_request');
    expect(rows).toEqual([{ closed_by: (await staff()).member.id, outcome }]);
  });

  it('is given once', async () => {
    const { id, confirm, admin, tools } = await office();
    await confirm();
    const staff = await (await admin())();
    await closeRequest(staff, id, { outcome: 'done', text: 'Готово.' }, tools);
    const second = closeRequest(staff, id, { outcome: 'refused', text: 'Не.' }, tools);
    await expect(second).rejects.toMatchObject({ code: 'conflict' });
    await expect(extendRequest(staff, id, 'Още време.', tools)).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('can take three months instead of one, with a reason that is told', async () => {
    const { desk, id, confirm, admin, tools, news, events, clock } = await office();
    await confirm();
    news();
    await tellOfMoreTime(id, desk);
    expect(news()).toEqual([]);

    clock.advance(20 * DAY);
    const staff = await (await admin())();
    news();
    await extendRequest(staff, id, 'Търсим в хартиения архив.', tools);
    await tellOfMoreTime(id, desk);
    const [letter] = news();
    for (const said of ['1 юни 2027', 'Търсим в хартиения архив.', 'https://cpdp.bg']) {
      expect(letter?.text).toContain(said);
    }
    expect(await events()).toEqual(['sent', 'confirmed', 'extended']);
    const twice = extendRequest(staff, id, 'И още.', tools);
    await expect(twice).rejects.toMatchObject({ code: 'conflict' });
  });

  it('can not be put off once the month is over', async () => {
    const { id, confirm, admin, tools, clock } = await office();
    await confirm();
    clock.advance(32 * DAY);
    const staff = await admin();
    const late = extendRequest(await staff(), id, 'Забравихме.', tools);
    await expect(late).rejects.toMatchObject({ code: 'conflict' });
  });

  it('is not possible before the address is confirmed, or for nothing', async () => {
    const { id, admin, tools } = await office();
    const staff = await (await admin())();
    const answer = { outcome: 'done', text: 'Готово.' } as const;
    for (const which of [id, randomUUID()]) {
      const attempts = [
        closeRequest(staff, which, answer, tools),
        extendRequest(staff, which, 'Още време.', tools),
      ];
      for (const attempt of await Promise.allSettled(attempts)) {
        expect(attempt).toMatchObject({ status: 'rejected', reason: { code: 'not_found' } });
      }
    }
  });

  it('is only for those who may give it', async () => {
    const { id, confirm, join, signedIn, tools } = await office();
    await confirm();
    const stranger = await signedIn(await join(EMAIL));
    const attempts = await Promise.allSettled([
      closeRequest(stranger, id, { outcome: 'done', text: 'Готово.' }, tools),
      extendRequest(stranger, id, 'Още време.', tools),
    ]);
    for (const attempt of attempts) {
      expect(attempt).toMatchObject({ status: 'rejected', reason: { code: 'forbidden' } });
    }
  });

  it('is tried again when the mailbox of whoever asked is gone', async () => {
    const { id, confirm, admin, tools, desk } = await office();
    await confirm();
    const staff = await (await admin())();
    await extendRequest(staff, id, 'Още време.', tools);
    await closeRequest(staff, id, { outcome: 'done', text: 'Готово.' }, tools);
    const gone = { ...desk, post: memoryPost([VERA]) };
    await expect(tellOfMoreTime(id, gone)).rejects.toThrow('no mailbox');
    await expect(bringAnswer(id, gone)).rejects.toThrow('no mailbox');
  });
});

describe('the daily letter to the team', () => {
  it('names what has to be answered in ten days or is late, once a day', async () => {
    const { desk, id, confirm, clock, news, tools } = await office();
    await confirm();
    const other = request({ email: 'petar@example.org' });
    await receiveRequest(VISITOR, other, tools);
    await askToConfirm(other.id, desk);
    news();

    clock.advance(20 * DAY);
    await remindOfRequests(desk);
    expect(news()).toEqual([]);

    clock.advance(2 * DAY);
    await remindOfRequests(desk);
    await remindOfRequests(desk);
    const [soon, ...others] = news();
    expect(others).toEqual([]);
    expect(soon?.to).toBe(TEAM);
    expect(soon?.text).toContain(`${requestNumber(id)}: най-късно на 1 април 2027`);
    expect(soon?.text).not.toContain(requestNumber(other.id));

    clock.advance(10 * DAY);
    await remindOfRequests(desk);
    expect(news()[0]?.text).toContain(`${requestNumber(id)}: срокът изтече на 1 април 2027`);
  });

  it('leaves out what is answered or was given more time', async () => {
    const { desk, id, confirm, clock, news, admin, tools } = await office();
    await confirm();
    clock.advance(25 * DAY);
    await remindOfRequests(desk);
    const staff = await (await admin())();
    await extendRequest(staff, id, 'Още време.', tools);
    news();
    clock.advance(DAY);
    await remindOfRequests(desk);
    expect(news()).toEqual([]);

    await closeRequest(staff, id, { outcome: 'done', text: 'Готово.' }, tools);
    clock.advance(60 * DAY);
    await remindOfRequests(desk);
    expect(news()).toEqual([]);
  });
});
