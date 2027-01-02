// @vitest-environment jsdom
import { RECEIPT_PAGES, REPORTS_PAGE } from '@rodnapamet/core/reports/letters';
import { CONTACT_LIMITS } from '@rodnapamet/contracts';
import { REPORT_KINDS } from '@rodnapamet/domain';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReceiptPage from '../../app/[locale]/signal/page.tsx';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { addressOf } from '../shell/places.ts';
import { ReportLink } from './ReportLink.tsx';

const ITEM = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80';
const TOKEN = 'a'.repeat(64);
const SENT = { number: 'AB12-CD34', receipt: TOKEN, isHidden: false };
const TITLE = 'Сигнал за тази страница';
const WORDS = 'На снимката е баба ми, а тя е жива.';
const link = () => screen.getByRole('link', { name: 'Съобщете' });

const start = () => {
  show(
    <ReportLink
      item={ITEM}
      href="/pishi-ni"
      to="/api/v1/reports"
      receipts="/signal"
      language="bg"
      limits={CONTACT_LIMITS}
    >
      Съобщете
    </ReportLink>,
  );
};
const openForm = async () => {
  start();
  fireEvent.click(link());
  await screen.findByRole('form', { name: TITLE });
};
const write = (words = WORDS) => {
  fireEvent.click(screen.getByLabelText(/Човек в нея е жив/u));
  fill(/Разкажете ни повече/u, words);
  fireEvent.click(screen.getByLabelText(/е вярно, доколкото знам/u));
};
/** Whether a click on the link leads away from the page. */
const leads = (held: object = {}) => {
  let isStopped = false;
  const watch = (event: Event) => {
    isStopped = event.defaultPrevented;
    // There is no other page here.
    event.preventDefault();
  };
  window.addEventListener('click', watch, { once: true });
  fireEvent.click(link(), held);
  return !isStopped;
};
const send = () => fireEvent.submit(screen.getByRole('form', { name: TITLE }));

beforeEach(startAfresh);

describe('the link below an item', () => {
  afterEach(() => {
    vi.doUnmock('./ReportForm.tsx');
    vi.resetModules();
  });

  it('opens the form in its place, and whoever listens hears its title', async () => {
    await openForm();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: TITLE }));
    expect(screen.queryByRole('link', { name: 'Съобщете' })).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it.each(['ctrlKey', 'metaKey', 'shiftKey'])('leaves a click with %s alone', (key) => {
    start();
    expect(leads({ [key]: true })).toBe(true);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('leads to the page for messages when the form does not arrive', async () => {
    vi.resetModules();
    vi.doMock('./ReportForm.tsx', () => Promise.reject(new Error('offline')));
    const { ReportLink: Link } = await import('./ReportLink.tsx');
    show(
      <Link
        item={ITEM}
        href="/pishi-ni"
        to=""
        receipts=""
        language="bg"
        limits={CONTACT_LIMITS}
        children="Съобщете"
      />,
    );
    expect(leads()).toBe(false);
    await vi.waitFor(() => {
      expect(leads()).toBe(true);
    });
  });
});

describe('a report', () => {
  it('needs only what is wrong', async () => {
    answer(202, SENT);
    await openForm();
    write();
    send();
    const thanks = await screen.findByText(/Номерът му е AB12-CD34\..*Дотогава тя се вижда/u);
    expect(document.activeElement?.contains(thanks)).toBe(true);
    expect(screen.getByRole('link', { name: 'Сигнал AB12-CD34' }).getAttribute('href')).toBe(
      `/signal#${TOKEN}`,
    );
    expect(asked()).toEqual([
      'POST /api/v1/reports',
      {
        id: expect.stringMatching(/^[\da-f-]{36}$/u) as string,
        item: ITEM,
        kind: 'alive',
        explanation: WORDS,
        isTrue: true,
        language: 'bg',
      },
    ]);
  });

  it('can say who sends it, and says that the page is hidden already', async () => {
    answer(202, { ...SENT, isHidden: true });
    await openForm();
    write();
    fill(/Вашето име/u, 'Рада');
    fill(/Вашият имейл/u, 'rada@example.com');
    send();
    await screen.findByText(/вече не се вижда в архива, докато не я проверим/u);
    expect(asked()[1]).toMatchObject({ name: 'Рада', email: 'rada@example.com' });
  });

  it('cannot go without an answer, an explanation and the promise that it is true', async () => {
    await openForm();
    const form = screen.getByRole<HTMLFormElement>('form', { name: TITLE });
    const missing = () =>
      [...form.querySelectorAll<HTMLInputElement>(':invalid')]
        .map(({ name }) => name)
        .filter(Boolean);
    expect(missing()).toEqual([...REPORT_KINDS.map(() => 'kind'), 'explanation', 'isTrue']);
    write();
    expect(missing()).toEqual([]);
  });

  it('goes only once while it is on its way, and is known again when it is sent once more', async () => {
    await openForm();
    write();
    answers.mockRejectedValueOnce(new Error('offline'));
    send();
    send();
    expect(screen.getByRole('button', { name: 'Изпращаме…' })).toBeTruthy();
    expect(await alert()).toContain('сигналът не тръгна');
    expect(addresses()).toHaveLength(1);
    const [, first] = asked();
    answer(202, SENT);
    send();
    await screen.findByText(/AB12-CD34\./u);
    expect(asked()[1]).toEqual(first);
  });

  it.each([
    [404, 'Тази страница вече не се вижда в архива.'],
    [429, 'Твърде много сигнали наведнъж.'],
    [409, 'сигналът не тръгна'],
  ])('that is refused with %i stays in the fields', async (status, words) => {
    answer(status);
    await openForm();
    write();
    send();
    expect(await alert()).toContain(words);
    expect(screen.getByDisplayValue(WORDS)).toBeTruthy();
  });

  it('shows beside each field what is wrong in it', async () => {
    answer(400, { error: { code: 'bad_request', fields: ['body.explanation', 'body.email'] } });
    await openForm();
    write('Не');
    fill(/Вашият имейл/u, 'rada@example');
    send();
    await screen.findByText('Напишете поне 10 знака.');
    expect(screen.getByText('Проверете имейла.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/Разкажете ни повече/u));
  });

  it('says that it did not go when something else is wrong', async () => {
    answer(400, { error: { code: 'bad_request', fields: ['body.item'] } });
    await openForm();
    write();
    send();
    expect(await alert()).toContain('сигналът не тръгна');
  });

  it('with a personal number does not leave the browser', async () => {
    await openForm();
    write('Там пише 7523169263, махнете го.');
    send();
    await screen.findByText('Тук има ЕГН. Моля, махнете го.');
    expect(addresses()).toEqual([]);
  });

  it('of a program that fills in everything goes nowhere', async () => {
    await openForm();
    write();
    fireEvent.change(screen.getByLabelText('Оставете това поле празно'), {
      target: { value: 'https://shop.example' },
    });
    send();
    expect(await alert()).toContain('dom@rodnapamet.bg');
    expect(addresses()).toEqual([]);
  });
});

describe('the page of a receipt', () => {
  const REPORT = {
    number: 'AB12-CD34',
    sentAt: '2027-03-01T23:30:00.000Z',
    kind: 'privacy',
    isHidden: false,
    ...{ answers: [], objection: null, canObjectUntil: null },
  };
  const facts = () => screen.getAllByRole('definition').map(({ textContent }) => textContent);
  const arrive = (language?: 'en') => {
    location.hash = TOKEN;
    show(<ReceiptPage />, language);
  };

  it('tells what was reported, when, and that we have not decided yet', async () => {
    answer(200, REPORT);
    arrive();
    expect(screen.getByText('Отваряме сигнала…')).toBeTruthy();
    await screen.findByText(/Още не сме решили/u);
    // In Bulgaria it was the second of March already.
    expect(facts()).toEqual(['AB12-CD34', '2 март 2027 г.', 'Показва нещо лично', 'Вижда се']);
    expect(asked()).toEqual(['POST /api/v1/reports/receipts', { token: TOKEN }]);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('says so when the page cannot be seen, also in English', async () => {
    answer(200, { ...REPORT, kind: 'alive', isHidden: true });
    arrive('en');
    await screen.findByText(/We have not decided yet/u);
    expect(facts().slice(1)).toEqual([
      'March 2, 2027',
      'A person in it is alive',
      'Cannot be seen now',
    ]);
  });

  it('asks for the whole link when a part is missing', async () => {
    location.hash = 'abc';
    show(<ReceiptPage />);
    expect(await alert()).toContain('Отворете цялата връзка');
    expect(addresses()).toEqual([]);
  });

  it('does not know every link', async () => {
    answer(404);
    arrive();
    expect(await alert()).toContain('Няма такъв сигнал.');
    expect(screen.queryByRole('button', { name: 'Опитайте пак' })).toBeNull();
  });

  it.each([
    [429, 'Твърде много опити.'],
    [500, 'dom@rodnapamet.bg'],
  ])('can be asked again after %i', async (status, words) => {
    answer(status);
    arrive();
    expect(await alert()).toContain(words);
    answer(200, REPORT);
    press('Опитайте пак');
    expect(screen.queryByRole('alert')).toBeNull();
    await screen.findByText(/Още не сме решили/u);
  });

  it('is where the letters lead, and our own letter leads to our desk', () => {
    expect(RECEIPT_PAGES).toEqual({
      bg: addressOf('/signal', 'bg'),
      en: addressOf('/signal', 'en'),
    });
    expect(REPORTS_PAGE).toBe(addressOf('/ekip/signali', 'bg'));
  });
});
