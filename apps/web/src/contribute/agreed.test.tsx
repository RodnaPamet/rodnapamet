// @vitest-environment jsdom
import { textToAsk } from '@rodnapamet/core/consent/texts';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { alert, answer, answers, asked, press, startAfresh } from '../../tests/answers.ts';
import { ID, TOLD, WHOLE, choose, kept, next, open } from '../../tests/telling.tsx';

const LIVING = 'Може ли да се познае жив човек?';
const OWN = 'На снимката съм аз';
const OTHER = 'Друг човек е съгласен';
const WRITE = 'Запиши съгласието';
const SLIP = 'Дай тази бележка на човека';
const { text, version } = textToAsk('photo', 'bg');

const given = (changes: object) => ({
  ...{ id: ID, way: 'spoken', givenAt: '2026-12-20T10:00:00.000Z', worth: 'stands' },
  ...changes,
});

beforeEach(startAfresh);

/** Opens the question about living people, with somebody in the picture. */
async function ask(...consents: readonly object[]) {
  await open({ ...WHOLE, facts: { ...TOLD, showsLiving: true }, consents }, 'Готово ли е?');
  press(`Промени: ${LIVING}`);
}

const sentIds = () =>
  answers.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => (JSON.parse(init?.body as string) as { readonly id: string }).id);

describe('people who agree to be seen in a photograph', () => {
  it('say so for themselves, and then nothing needs to be covered', async () => {
    await ask();
    press('Напред');
    expect(await alert()).toMatch(/Закрий поне едно лице, запиши съгласие/u);

    press(OWN);
    expect(document.activeElement?.textContent).toBe(OWN);
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText('Как се съгласи?')).toBeNull();
    answer(201, { code: null });
    press('Давам съгласие');
    expect(await screen.findByText(/^Твоето съгласие, /u)).toBeTruthy();
    expect(asked()).toEqual([
      `POST /api/v1/archive/items/${ID}/consents`,
      { id: expect.any(String) as string, way: 'tap', textVersion: version, language: 'bg' },
    ]);
    expect(document.activeElement?.textContent).toBe('Съгласия');
    expect(screen.queryByRole('button', { name: OWN })).toBeNull();

    await next('Готово ли е?');
    expect(kept()).toMatchObject({ showsLiving: true, hidden: [] });
    press(`Промени: ${LIVING}`);
    expect(screen.getByText(/^Твоето съгласие, /u)).toBeTruthy();
  });

  it('who have no account get a slip, before anything else goes on', async () => {
    await ask();
    press(OTHER);
    expect(screen.getByText(/Прочети този текст/u)).toBeTruthy();
    press(WRITE);
    expect(await alert()).toBe('Избери как се съгласи.');
    await choose('Каза „да“ пред мен');
    answer(201, { code: '123456789012' });
    press(WRITE);
    expect(await screen.findByRole('heading', { name: SLIP })).toBe(document.activeElement);
    expect(asked()[1]).toMatchObject({ way: 'spoken' });
    expect(screen.getByText('1234 5678 9012')).toBeTruthy();
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByText(`${location.host}/ottegli-saglasie`)).toBeTruthy();
    expect(screen.getByText('dom@rodnapamet.bg')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Напред' })).toBeNull();

    const print = vi.spyOn(window, 'print').mockReturnValue();
    press('Отпечатай');
    expect(print).toHaveBeenCalledOnce();
    press('Бележката е дадена');
    expect(document.activeElement?.textContent).toBe('Съгласия');
    expect(screen.getByText(/^Съгласие на глас, /u)).toBeTruthy();
  });

  it('are asked once more if it was not written down, and it stays the same consent', async () => {
    await ask();
    press(OTHER);
    await choose(/Подписа текста на хартия/u);
    for (const [status, words] of [
      [503, /Не успяхме да запишем съгласието/u],
      [429, /Твърде много съгласия/u],
      [409, /Нещо се промени междувременно/u],
    ] as const) {
      answer(status, { error: { code: 'conflict' } });
      press(WRITE);
      expect(await screen.findByText(words)).toBeTruthy();
    }
    answer(201, { code: '123456789012' });
    press(WRITE);
    await screen.findByRole('heading', { name: SLIP });
    expect(new Set(sentIds()).size).toBe(1);
    press('Бележката е дадена');

    press(OTHER);
    await choose(/Подписа текста на хартия/u);
    answer(201, { code: '210987654321' });
    press(WRITE);
    await screen.findByText('2109 8765 4321');
    expect(new Set(sentIds()).size).toBe(2);
    press('Бележката е дадена');
    const all = screen.getByRole('list', { name: 'Съгласия' });
    expect(within(all).getAllByRole('listitem')).toHaveLength(2);
  });

  it('are not forgotten in the middle', async () => {
    await ask(given({}));
    press(OTHER);
    press('Напред');
    expect(await alert()).toBe('Запиши съгласието или го откажи.');
    expect(document.activeElement?.textContent).toBe(WRITE);
    press('Отказ');
    expect(document.activeElement?.textContent).toBe('Съгласия');
    press(OTHER);
    expect(screen.queryByRole('alert')).toBeNull();
    press('Отказ');
    await next('Готово ли е?');
  });

  it('can change their mind, and then a face has to be covered again', async () => {
    await ask(
      given({ id: '1', way: 'tap', worth: 'ended' }),
      given({ id: '2', way: 'signed', worth: 'overtaken' }),
    );
    expect(screen.getByText('Оттеглено е.')).toBeTruthy();
    expect(screen.getByText(/Попитай пак/u)).toBeTruthy();
    expect(screen.getByText('Съгласие с подпис, 20 декември 2026 г.')).toBeTruthy();
    expect(screen.getByRole('button', { name: OWN })).toBeTruthy();
    press('Напред');
    expect(await alert()).toMatch(/Закрий поне едно лице/u);
  });

  it('are not asked if nobody can be recognised', async () => {
    await ask();
    press(OWN);
    await choose('Не');
    expect(screen.queryByText('Съгласия')).toBeNull();
    await next('Готово ли е?');
    expect(kept()).toMatchObject({ showsLiving: false });
  });
});
