// @vitest-environment jsdom
import type { FoundMember, OpenedMember } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { act, cleanup, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as page from '../../app/[locale]/ekip/page.tsx';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  dialog,
  fill,
  press,
  startAfresh,
  unfold,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { OnlyTeam } from './OnlyTeam.tsx';

beforeAll(teachDialogs);
beforeEach(startAfresh);

const ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';
const ACCOUNT = `/api/v1/staff/members/${ID}`;
const NEW: FoundMember = {
  id: ID,
  since: '2026-03-01T10:00:00.000Z',
  roles: [],
  leavesAt: null,
  isSuspended: false,
  isYou: false,
  space: { used: 0, gigabytes: 20, until: null },
};
const MODERATOR: FoundMember = {
  ...NEW,
  roles: [
    {
      role: 'moderator',
      settlement: null,
      settlementName: null,
      since: '2026-05-04T10:00:00.000Z',
    },
  ],
};
const OPENED: OpenedMember = {
  id: ID,
  since: NEW.since,
  language: 'bg',
  email: 'rada@example.com',
  phone: null,
  name: 'Рада',
  age: 'grown',
  entrance: {
    hasPassword: true,
    appSince: '2026-04-02T10:00:00.000Z',
    recoveryCodesLeft: 7,
    passkeys: 1,
    providers: ['google'],
  },
  lastUsedAt: '2026-12-20T10:00:00.000Z',
  roles: [],
  leavesAt: null,
  isDeathReported: false,
  suspension: null,
  recovery: null,
};
const REASON = 'Не може да влезе, искане 3F2A-91BC';

/** The page as somebody with this role sees it. */
async function enter(role: 'admin' | 'moderator' = 'admin') {
  answer(200, {
    roles: [role],
    sessions: [],
    profile: null,
    broughtOver: null,
    leavesAt: null,
    suspension: null,
  });
  show(<page.default />);
  await screen.findByRole('form', { name: 'Намери профил' });
}

const form = (name: string) => within(screen.getByRole('form', { name }));

async function find(member: FoundMember | null, who = 'rada@example.com') {
  answer(200, { member });
  fill('Имейл, телефон или номер на профил', who);
  press('Търси');
  await (member === null
    ? screen.findByText('Няма такъв профил.')
    : screen.findByText('Намерен профил'));
}

describe('whoever opens the page', () => {
  it('sees only a sentence if they are not of our team', async () => {
    answer(200, { roles: ['trusted'] });
    show(<page.default />);
    await screen.findByText(/^Тази страница е за екипа ни/u);
    expect(screen.queryByRole('form')).toBeNull();
    expect(asked()).toEqual(['GET /api/v1/profile']);
  });

  it('is asked to sign in if nobody is signed in', async () => {
    answer(401);
    show(<page.default />);
    expect(await screen.findByRole('link', { name: 'Вход' })).toBeDefined();
  });

  it('can ask again if we did not answer', async () => {
    answer(500);
    show(<page.default />);
    expect(await alert()).toBe('Не успяхме да видим дали си от екипа.');
    answer(200, { roles: ['moderator'] });
    press('Опитай пак');
    await screen.findByRole('form', { name: 'Намери профил' });
  });

  it('gets nothing with the page itself', () => {
    const texts = { loading: '', notLoaded: '', again: '', notYou: '', signIn: '', notTeam: '' };
    const page = (
      <OnlyTeam profile="/" home="/" texts={texts}>
        {() => 'Намери профил'}
      </OnlyTeam>
    );
    expect(renderToStaticMarkup(page)).toBe('');
  });
});

it('leads administrators to the requests about data, and nobody else', async () => {
  await enter('admin');
  const link = screen.getByRole('link', { name: 'Искания за данни' });
  expect(link.getAttribute('href')).toBe('/ekip/iskaniya');
  cleanup();
  await enter('moderator');
  expect(screen.queryByRole('link', { name: 'Искания за данни' })).toBeNull();
});

describe('finding an account', () => {
  it.each([
    ['rada@example.com', { by: 'email', email: 'rada@example.com' }],
    ['0881234567', { by: 'phone', phone: '+359881234567' }],
    [ID, { by: 'id', id: ID }],
  ])('by %s says that it is there, and not whose it is', async (who, wish) => {
    await enter();
    await find(NEW, who);
    expect(asked()).toEqual(['POST /api/v1/staff/member-searches', wish]);
    expect(screen.getByText(ID)).toBeDefined();
    expect(screen.getByText('отворен')).toBeDefined();
    expect(screen.getByText('1 март 2026 г.')).toBeDefined();
    expect(
      screen.getByRole('link', { name: 'Какво се е случвало с този профил' }).getAttribute('href'),
    ).toBe(`/ekip/zapis#to-${ID}`);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('says when there is none, where whoever hears the page goes on', async () => {
    await enter();
    await find(null);
    expect(document.activeElement?.textContent).toBe('Няма такъв профил.');
  });

  it('asks nothing about what is no address, number or account', async () => {
    await enter();
    fill('Имейл, телефон или номер на профил', 'Рада Петрова');
    press('Търси');
    expect(screen.getByText(/^Това не е имейл, български/u)).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByLabelText('Имейл, телефон или номер на профил'),
    );
    expect(answers).toHaveBeenCalledOnce();
  });

  it('fills in the number that comes with a link, but leaves the search to a person', async () => {
    location.hash = `#${ID}`;
    await enter();
    expect(screen.getByDisplayValue(ID)).toBeDefined();
    expect(answers).toHaveBeenCalledOnce();
  });

  it.each([
    [429, 'Това бяха много опити наведнъж. Почакай малко и опитай пак.'],
    [403, /^Не успяхме\. Опитай пак\./u],
    [500, /^Не успяхме\. Опитай пак\./u],
  ])('says what is the matter with an answer %d', async (status, words) => {
    await enter();
    answer(status);
    fill('Имейл, телефон или номер на профил', ID);
    press('Търси');
    expect(await alert()).toMatch(words);
  });

  it('shows what the server did not accept', async () => {
    await enter();
    answer(400, { error: { code: 'bad_request', fields: ['body.who'] } });
    fill('Имейл, телефон или номер на профил', ID);
    press('Търси');
    expect(await screen.findByText(/^Това не е имейл, български/u)).toBeDefined();
  });

  it('asks to sign in again when the session is over', async () => {
    await enter();
    answer(401);
    answer(401);
    fill('Имейл, телефон или номер на профил', ID);
    press('Търси');
    expect(await screen.findByRole('link', { name: 'Вход' })).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });
});

describe('opening the data', () => {
  it('needs a reason, and then shows what we have', async () => {
    await enter('moderator');
    await find(NEW);
    unfold('Отвори данните');
    fill('За какво ти трябват', 'recovery');
    fill('Причина', REASON, form('Отвори данните'));
    answer(201, OPENED);
    press('Отвори');
    await screen.findByText('Рада');
    expect(asked()).toEqual([`POST ${ACCOUNT}/openings`, { purpose: 'recovery', reason: REASON }]);
    for (const words of [
      'rada@example.com',
      '18 или повече години',
      'Google',
      '20 декември 2026 г.',
    ])
      expect(screen.getByText(words)).toBeDefined();
    expect(screen.queryByRole('form', { name: 'Отвори данните' })).toBeNull();
    expect(document.activeElement?.textContent).toContain('rada@example.com');
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('says what we do not have, and what else there is to know', async () => {
    await enter();
    await find(NEW);
    unfold('Отвори данните');
    fill('Причина', REASON, form('Отвори данните'));
    answer(201, {
      ...OPENED,
      name: null,
      email: null,
      phone: '+359881234567',
      age: 'unknown',
      lastUsedAt: null,
      isDeathReported: true,
      entrance: { ...OPENED.entrance, hasPassword: false, appSince: null, providers: [] },
      suspension: {
        since: '2026-12-01T10:00:00.000Z',
        until: '2027-01-20T10:00:00.000Z',
        ground: 'law',
        cause: 'report',
        explanation: 'Първо.\nВторо.',
      },
    } satisfies OpenedMember);
    press('Отвори');
    await screen.findByText('Има съобщение, че човекът е починал.');
    expect(screen.getByText('в момента не е влязъл никъде')).toBeDefined();
    expect(screen.getByText(/^до 20 януари 2027 г\./u)).toBeDefined();
    expect(screen.getByText('Второ.')).toBeDefined();
  });

  it('keeps an ЕГН out of the record', async () => {
    await enter();
    await find(NEW);
    unfold('Отвори данните');
    fill('Причина', 'Човекът каза, че е 7523169263', form('Отвори данните'));
    press('Отвори');
    expect(screen.getByText(/^Провери причината/u)).toBeDefined();
    expect(answers).toHaveBeenCalledTimes(2);
  });

  it('says when the account has gone', async () => {
    await enter();
    await find(NEW);
    unfold('Отвори данните');
    fill('Причина', REASON, form('Отвори данните'));
    answer(404);
    press('Отвори');
    expect(await alert()).toBe('Този профил вече го няма.');
  });

  it('is for others to do with one’s own account', async () => {
    await enter();
    await find({ ...NEW, isYou: true });
    expect(screen.getByText(/^Това е твоят профил/u)).toBeDefined();
    expect(screen.queryByText('Отвори данните')).toBeNull();
    expect(screen.queryByText('Спри профила')).toBeNull();
    expect(screen.queryByText('Смени ролите')).toBeNull();
  });
});

describe('suspending an account', () => {
  const EXPLANATION = 'Качва чужди снимки, въпреки че го помолихме да спре.';

  async function suspend(days = '') {
    await enter('moderator');
    await find(NEW);
    unfold('Спри профила');
    fill('Какво се е случило', EXPLANATION);
    fill('За колко дни', days);
  }
  const send = () => {
    press('Спри профила', within(screen.getByRole('form', { name: 'Спри профила' })));
  };

  it.each([
    ['', null],
    ['30', 30],
  ])('for "%s" days sends the reasons, and says so', async (days, sent) => {
    await suspend(days);
    answer(201);
    send();
    await screen.findByText('Профилът е спрян. Писахме на човека защо.');
    expect(asked()).toEqual([
      `POST ${ACCOUNT}/suspension`,
      { ground: 'law', cause: 'report', explanation: EXPLANATION, days: sent },
    ]);
    expect(screen.getByText('спрян')).toBeDefined();
    expect(document.activeElement?.contains(screen.getByText(ID))).toBe(true);
  });

  it.each(['0', '366', '2,5', 'две'])('for "%s" days is not possible', async (days) => {
    await suspend(days);
    send();
    expect(screen.getByText('Напиши число от 1 до 365 или остави полето празно.')).toBeDefined();
    expect(answers).toHaveBeenCalledTimes(2);
  });

  it('keeps an ЕГН out of the reasons', async () => {
    await suspend();
    fill('Какво се е случило', 'Публикува ЕГН 7523169263 на съсед.');
    send();
    expect(screen.getByText('Провери обяснението. Без ЕГН, моля.')).toBeDefined();
  });

  it('says when a colleague was faster', async () => {
    await suspend();
    answer(409);
    send();
    expect(await alert()).toBe('Профилът вече е спрян.');
  });

  it('can be ended', async () => {
    await enter('moderator');
    await find({ ...NEW, isSuspended: true, leavesAt: '2027-01-05T10:00:00.000Z' });
    expect(screen.getByText('спрян, ще бъде изтрит на 5 януари 2027 г.')).toBeDefined();
    press('Отвори профила отново');
    expect(await accessibilityProblems(document.body)).toEqual([]);
    answer(200);
    press('Отвори профила отново', dialog());
    await screen.findByText('Профилът пак е отворен. Писахме на човека.');
    expect(asked()).toEqual([`DELETE ${ACCOUNT}/suspension`]);
    expect(screen.getByText('ще бъде изтрит на 5 януари 2027 г.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('of somebody of our team is for an admin', async () => {
    await enter('moderator');
    await find(MODERATOR);
    expect(screen.getByText('модератор от 4 май 2026 г.')).toBeDefined();
    expect(screen.getByText(/^Това е профил на човек от екипа/u)).toBeDefined();
    expect(screen.queryByText('Спри профила')).toBeNull();
    expect(screen.getByText('Отвори данните')).toBeDefined();
  });
});

describe('giving a lost account back', () => {
  it('begins with a new way in, and with how we know whose the account is', async () => {
    await enter('moderator');
    await find(MODERATOR);
    unfold('Върни изгубен профил');
    fill('Нов имейл или мобилен телефон', 'rada.new@example.com');
    fill('Как знаем чий е профилът', 'knows_account');
    expect(await accessibilityProblems(document.body)).toEqual([]);
    answer(201);
    press('Започни');
    await screen.findByText(/^Започнахме и писахме на човека навсякъде/u);
    expect(asked()).toEqual([
      `POST ${ACCOUNT}/recoveries`,
      { by: 'email', email: 'rada.new@example.com', check: 'knows_account' },
    ]);
    // One at a time, so there is nothing more to begin.
    expect(screen.queryByText('Върни изгубен профил')).toBeNull();
  });

  it('can be to a telephone, but not to the number of an account', async () => {
    await enter('moderator');
    await find(NEW);
    unfold('Върни изгубен профил');
    fill('Нов имейл или мобилен телефон', ID);
    fill('Как знаем чий е профилът', 'seen');
    const before = addresses().length;
    press('Започни');
    await screen.findByText('Това не е имейл или български мобилен телефон.');
    expect(addresses()).toHaveLength(before);

    fill('Нов имейл или мобилен телефон', '0888 123 456');
    answer(409);
    press('Започни');
    expect(await alert()).toMatch(/^Или вече връщаме този профил/u);
    expect(asked()[1]).toEqual({ by: 'phone', phone: '+359888123456', check: 'seen' });
  });

  it('waits until somebody says how we know', async () => {
    await enter('moderator');
    await find(NEW);
    unfold('Върни изгубен профил');
    fill('Нов имейл или мобилен телефон', 'rada.new@example.com');
    const before = addresses().length;
    press('Започни');
    const check = screen.getByLabelText<HTMLSelectElement>('Как знаем чий е профилът');
    expect(check.validity.valueMissing).toBe(true);
    expect(addresses()).toHaveLength(before);
  });

  it('is for others to do with one’s own account', async () => {
    await enter('admin');
    await find({ ...NEW, isYou: true });
    expect(screen.queryByText('Върни изгубен профил')).toBeNull();
  });

  it('is on a page of its own from then on, for all of our team', async () => {
    await enter('moderator');
    const link = screen.getByRole('link', { name: 'Изгубени профили' });
    expect(link.getAttribute('href')).toBe('/ekip/izgubeni-profili');
  });
});

describe('a wrong age', () => {
  const correct = (day: string, reason = REASON) => {
    unfold('Поправи възрастта');
    const here = form('Поправи възрастта');
    for (const [label, value] of [
      ['Ден', day],
      ['Месец', '5'],
      ['Година', '1950'],
      ['Причина', reason],
    ] as const)
      fill(label, value, here);
    press('Поправи', here);
  };

  it('is corrected with a reason', async () => {
    await enter('moderator');
    await find(NEW);
    answer(200);
    correct('24');
    await screen.findByText('Възрастта е поправена.');
    expect(asked()).toEqual([
      `POST ${ACCOUNT}/age-corrections`,
      { bornOn: '1950-05-24', reason: REASON },
    ]);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('stays if the day or the reason can not be right', async () => {
    await enter();
    await find(NEW);
    answer(400, { error: { code: 'bad_request', fields: ['body.bornOn'] } });
    correct('31');
    expect(await screen.findByText(/^Провери деня, месеца и годината/u)).toBeDefined();
    const before = addresses().length;
    correct('24', 'Каза, че е 7523169263 и пита');
    expect(await screen.findByText(/^Провери причината/u)).toBeDefined();
    expect(addresses()).toHaveLength(before);
  });

  it('can not be corrected before the member has told us any', async () => {
    await enter();
    await find(NEW);
    answer(409);
    correct('24');
    expect(await alert()).toMatch(/^Човекът още не ни е казал рождения си ден/u);
  });

  it('of one’s own is for others to correct', async () => {
    await enter();
    await find({ ...NEW, isYou: true });
    expect(screen.queryByText('Поправи възрастта')).toBeNull();
  });
});

describe('the space for files', () => {
  const title = 'Промени мястото за файлове';
  const change = (gigabytes: string, days = '', reason = REASON) => {
    unfold(title);
    const here = form(title);
    for (const [label, value] of [
      ['Колко гигабайта', gigabytes],
      ['За колко дни', days],
      ['Причина', reason],
    ] as const)
      fill(label, value, here);
    press('Промени', here);
  };

  it('is changed by an admin for a while, with a reason', async () => {
    await enter();
    await find(NEW);
    expect(screen.getByText('Заети 0 от 20 GB')).toBeDefined();
    answer(200, {
      space: { used: 5 * 1024 ** 3, gigabytes: 300, until: '2028-01-02T10:00:00.000Z' },
    });
    change('300', '365');
    await screen.findByText('Мястото е променено.');
    expect(asked()).toEqual([
      `POST ${ACCOUNT}/space-changes`,
      { gigabytes: 300, days: 365, reason: REASON },
    ]);
    expect(screen.getByText(/^Заети 5 от 300 GB, до 2 януари 2028/u)).toBeDefined();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('is for good if nobody says for how long', async () => {
    await enter();
    await find({ ...NEW, space: { used: 1000, gigabytes: 300, until: null } });
    expect(screen.getByText('Заети 0,1 от 300 GB')).toBeDefined();
    answer(200, { space: NEW.space });
    change('20');
    await screen.findByText('Мястото е променено.');
    expect(asked()[1]).toEqual({ gigabytes: 20, days: null, reason: REASON });
    expect(screen.getByText('Заети 0 от 20 GB')).toBeDefined();
  });

  it.each([
    ['19', '', /^Напиши число от 20 до 2000/u],
    ['2001', '', /^Напиши число от 20 до 2000/u],
    ['20,5', '', /^Напиши число от 20 до 2000/u],
    ['много', '', /^Напиши число от 20 до 2000/u],
    ['300', '0', /^Напиши число от 1 до 3650/u],
    ['300', '3651', /^Напиши число от 1 до 3650/u],
  ])('is not %s gigabytes for "%s" days', async (gigabytes, days, words) => {
    await enter();
    await find(NEW);
    const before = addresses().length;
    change(gigabytes, days);
    expect(await screen.findByText(words)).toBeDefined();
    expect(addresses()).toHaveLength(before);
  });

  it('needs a reason', async () => {
    await enter();
    await find(NEW);
    change('300', '', 'Каза, че е 7523169263 и пита');
    expect(await screen.findByText(/^Провери причината/u)).toBeDefined();
  });

  it('is only seen by a moderator, and is for others to change if it is one’s own', async () => {
    await enter('moderator');
    await find(NEW);
    expect(screen.getByText('Заети 0 от 20 GB')).toBeDefined();
    expect(screen.queryByText(title)).toBeNull();
    cleanup();
    await enter();
    await find({ ...NEW, isYou: true });
    expect(screen.queryByText(title)).toBeNull();
  });
});

it('the way to the consents of somebody who calls is here too', async () => {
  await enter('moderator');
  const link = screen.getByRole('link', { name: 'Съгласия по телефона' });
  expect(link.getAttribute('href')).toBe('/ekip/saglasiya');
});

describe('the roles', () => {
  it('are given and taken by an admin', async () => {
    await enter();
    await find(MODERATOR);
    unfold('Смени ролите');
    press('Дай ролята „администратор“');
    answer(200);
    press('Дай ролята „администратор“', dialog());
    await screen.findByText('Готово. Писахме на човека кои са ролите му сега.');
    expect(asked()).toEqual([`PUT ${ACCOUNT}/roles/admin`]);
    expect(screen.getByText(/^администратор от /u)).toBeDefined();

    press('Отнеми ролята „модератор“');
    answer(200);
    press('Отнеми ролята „модератор“', dialog());
    await screen.findByRole('button', { name: 'Дай ролята „модератор“' });
    expect(asked()).toEqual([`DELETE ${ACCOUNT}/roles/moderator`]);
    expect(screen.queryByText(/^модератор от /u)).toBeNull();
  });

  const STEWARD: FoundMember = {
    ...NEW,
    roles: [
      {
        role: 'steward',
        since: '2026-12-05T10:00:00.000Z',
        settlement: '12',
        settlementName: 'Белица',
      },
      {
        role: 'steward',
        since: '2026-12-06T10:00:00.000Z',
        settlement: '11',
        settlementName: 'Трявна',
      },
    ],
  };

  it('of a steward name the place, which can be taken away by a moderator too', async () => {
    await enter('moderator');
    await find(STEWARD);
    expect(screen.getByRole('link', { name: 'пазител на Белица' }).getAttribute('href')).toBe(
      '/selo/12',
    );
    press('Отнеми мястото Белица');
    answer(200);
    press('Отнеми мястото Белица', dialog());
    await screen.findByText('Готово. Писахме на човека кои са ролите му сега.');
    expect(asked()).toEqual([`DELETE ${ACCOUNT}/stewardships/12`]);
    expect(screen.queryByRole('link', { name: 'пазител на Белица' })).toBeNull();
    expect(screen.getByRole('link', { name: 'пазител на Трявна' })).toBeDefined();
  });

  it('are not for a moderator to change', async () => {
    await enter('moderator');
    await find(NEW);
    expect(screen.getByText('Спри профила', { selector: 'summary, summary *' })).toBeDefined();
    expect(screen.queryByText('Смени ролите')).toBeNull();
  });

  it('of our team need a second step first', async () => {
    await enter();
    await find(NEW);
    unfold('Смени ролите');
    press('Дай ролята „модератор“');
    answer(409);
    press('Дай ролята „модератор“', dialog());
    expect(await alert()).toMatch(/^Първо човекът трябва/u);
    press('Затвори', dialog());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('may have changed in the meantime', async () => {
    await enter();
    await find(MODERATOR);
    unfold('Смени ролите');
    press('Отнеми ролята „модератор“');
    answer(404);
    answer(200, { roles: ['admin'] });
    await act(async () => {
      press('Отнеми ролята „модератор“', dialog());
      await Promise.resolve();
    });
    await screen.findByText('Нещо по този профил се е сменило междувременно. Потърси го отново.');
  });
});
