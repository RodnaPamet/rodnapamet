// @vitest-environment jsdom
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import ReceiptPage from '../../../app/[locale]/signal/page.tsx';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  press,
  startAfresh,
} from '../../../tests/answers.ts';
import { show } from '../../../tests/show.tsx';

const TOKEN = 'a'.repeat(64);
const WORDS = 'Защо не сте съгласни';
const OBJECTION = 'Не е вярно.\n\nЖивял съм там.';
const ANSWER = {
  ...{ answeredAt: '2027-03-02T10:00:00.000Z', outcome: 'unfounded' },
  text: 'Гледахме я двама.\n\nМястото е вярно.',
};
const REPORT = {
  ...{ number: 'AB12-CD34', sentAt: '2027-03-01T10:00:00.000Z', kind: 'mistake' },
  ...{ isHidden: false, answers: [ANSWER], objection: null, canObjectUntil: '2027-09-02' },
};
const OBJECTED = {
  ...{ ...REPORT, canObjectUntil: null },
  objection: { objectedAt: '2027-03-03T10:00:00.000Z', text: OBJECTION },
};
const SETTLED = {
  ...OBJECTED,
  answers: [
    ANSWER,
    { answeredAt: '2027-03-04T10:00:00.000Z', outcome: 'corrected', text: 'Поправихме го.' },
  ],
};

const arrive = async (report: object, language?: 'en') => {
  location.hash = TOKEN;
  answer(200, report);
  show(<ReceiptPage />, language);
  await screen.findByText(language ? 'Number' : 'Номер');
};
/** What the page tells of our answers, after the four facts about the report. */
const told = () =>
  screen
    .getAllByRole('definition')
    .slice(4)
    .map((value) => [
      value.previousElementSibling?.textContent,
      [...value.querySelectorAll('p')].map(({ textContent }) => textContent),
    ]);
const form = () => screen.queryByRole('form', { name: 'Възражение' });

beforeEach(startAfresh);

describe('the receipt of a report that we have answered', () => {
  it('shows what we have decided and why, and until when one can object', async () => {
    await arrive(REPORT);
    expect(told()).toEqual([
      [
        'Отговорихме ви на 2 март 2027 г.',
        ['Страницата остава, както е.', 'Гледахме я двама.', 'Мястото е вярно.'],
      ],
    ]);
    expect(screen.queryByText(/Още не сме решили/u)).toBeNull();
    expect(screen.getByText(/^До 2 септември 2027 г\. можете/u)).toBeTruthy();
    expect(form()).toBeTruthy();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('says that the objection waits', async () => {
    await arrive(OBJECTED);
    expect(told()[1]).toEqual(['Възразихте на 3 март 2027 г.', ['Не е вярно.', 'Живял съм там.']]);
    expect(screen.getByText(/^Получихме възражението ви\./u)).toBeTruthy();
    expect(form()).toBeNull();
  });

  it('ends with the answer of somebody else, also in English', async () => {
    await arrive(SETTLED, 'en');
    expect(told().map(([name]) => name)).toEqual([
      'We answered you on March 2, 2027',
      'You objected on March 3, 2027',
      'We answered again on March 4, 2027',
    ]);
    expect(screen.getByText(/^This is our last answer\./u)).toBeTruthy();
    expect(screen.queryByText(/^We have your objection\./u)).toBeNull();
  });

  it('offers nothing more when the page has gone from the archive', async () => {
    const answers = [{ ...ANSWER, outcome: 'not_shown' }];
    await arrive({ ...REPORT, isHidden: true, answers, canObjectUntil: null });
    expect(told()[0]?.[1]?.[0]).toBe('Страницата вече не се вижда в архива.');
    expect(form()).toBeNull();
  });
});

describe('an objection', () => {
  it('goes with the link, and the page then shows it', async () => {
    await arrive(REPORT);
    fill(WORDS, OBJECTION);
    answer(200, OBJECTED);
    press('Изпратете');
    const said = await screen.findByText(/^Получихме възражението ви\./u);
    expect(document.activeElement?.contains(said)).toBe(true);
    expect(asked()).toEqual([
      'POST /api/v1/reports/objections',
      { token: TOKEN, objection: OBJECTION },
    ]);
    expect(told()).toHaveLength(2);
    expect(form()).toBeNull();
  });

  it('goes only once while it is on its way', async () => {
    await arrive(REPORT);
    fill(WORDS, OBJECTION);
    answers.mockReturnValueOnce(new Promise(() => undefined));
    press('Изпратете');
    press('Изпращаме…');
    expect(addresses()).toHaveLength(2);
  });

  it('with a personal number does not leave the browser', async () => {
    await arrive(REPORT);
    fill(WORDS, 'Тя е с номер 7523169263.');
    press('Изпратете');
    expect(await screen.findByText('Тук има ЕГН. Моля, махнете го.')).toBeTruthy();
    expect(addresses()).toHaveLength(1);
  });

  it('says what is wrong in it', async () => {
    await arrive(REPORT);
    fill(WORDS, '          не');
    answer(400, { error: { code: 'bad_request', fields: ['body.objection'] } });
    press('Изпратете');
    expect(await screen.findByText('Напишете поне 10 знака.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(WORDS, { exact: false }));
  });

  it.each([
    [400, 'dom@rodnapamet.bg'],
    [404, 'Вече не може да се възрази.'],
    [409, 'Вече не може да се възрази.'],
    [429, 'Твърде много опити.'],
    [500, 'dom@rodnapamet.bg'],
  ])('that the server refuses with %i can be sent again', async (status, words) => {
    await arrive(REPORT);
    fill(WORDS, OBJECTION);
    answer(status);
    press('Изпратете');
    expect(await alert()).toContain(words);
    answer(200, OBJECTED);
    press('Изпратете');
    await screen.findByText(/^Получихме възражението ви\./u);
  });
});
