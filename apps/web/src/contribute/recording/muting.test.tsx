// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { alert, answer, press, startAfresh } from '../../../tests/answers.ts';
import {
  moveTo,
  named,
  nextToEnd,
  openRecording,
  playsAt,
  TALK,
  told,
} from '../../../tests/recordings.tsx';
import { choose, FILE, next } from '../../../tests/telling.tsx';

const HEADING = 'Какво да не се чува?';
const END = 'Готово ли е?';
const LIVING = 'Говори ли се за друг жив човек?';

type Files = ReturnType<typeof named>['files'];
type Moments = readonly { readonly from: number; readonly to: number }[];

/** A talk about somebody else who is alive, with what is muted already in its two parts. */
const aboutOthers = (muted: readonly Moments[] = [], showsLiving = true) => {
  const item = named(TALK);
  const files = item.files.map((file, place) => ({ ...file, muted: muted[place] ?? [] })) as Files;
  return { ...item, facts: { ...item.facts, showsLiving }, files };
};
async function openIt(...[muted, showsLiving]: Parameters<typeof aboutOthers>) {
  await openRecording(aboutOthers(muted, showsLiving), END);
  press(`Промени: ${HEADING}`);
  await screen.findByRole('heading', { name: HEADING });
}
const list = () => screen.getByRole('list', { name: 'Заглушени места' });
const entries = () =>
  within(list())
    .getAllByText(/–/u)
    .map((entry) => entry.textContent);

beforeEach(() => {
  startAfresh();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
});

describe('what others shall not hear', () => {
  it('is asked only about a recording in which somebody else is talked about', async () => {
    await openRecording(aboutOthers([], false), END);
    expect(screen.queryByText(HEADING)).toBeNull();
    press(`Промени: ${LIVING}`);
    await choose('Да, или може би');
    await next(HEADING);
    expect(screen.getByText('Още нищо не е заглушено.')).toBeTruthy();
    await nextToEnd();
    expect(told().muted).toEqual([]);
    expect(screen.getByText('Заглушени места: 0')).toBeTruthy();
    press(`Промени: ${LIVING}`);
    await choose('Не');
    await nextToEnd();
  });

  it('is from one place of the player to another, whose second is silent as well', async () => {
    await openIt();
    playsAt(12.9);
    press('Тишината започва на Част 1, 0:12');
    expect(screen.getByText('Начало: Част 1, 0:12.', { exact: false })).toBeTruthy();
    moveTo(5);
    expect(screen.getByText(/Сега премести записа там/u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Заглуши от/u })).toBeNull();
    moveTo(20);
    answer(200);
    press('Заглуши от Част 1, 0:12 до 0:21');
    expect(await screen.findByRole('list', { name: 'Заглушени места' })).toBeTruthy();
    expect(told().muted).toEqual([{ file: FILE, moments: [{ from: 12, to: 21 }] }]);
    expect(entries()).toEqual(['Част 1, 0:12 – 0:21']);
    expect(screen.queryByText(/^Начало:/u)).toBeNull();
    await nextToEnd();
    expect(screen.getByText('Заглушени места: 1')).toBeTruthy();
  });

  it('can be heard by the contributor, and taken out again', async () => {
    await openIt([[{ from: 12, to: 21 }], [{ from: 1, to: 3 }]], false);
    expect(entries()).toEqual(['Част 1, 0:12 – 0:21', 'Част 2, 0:01 – 0:03']);
    press('Чуй мястото на Част 1, 0:12');
    expect(screen.getByLabelText<HTMLInputElement>('Място в записа').value).toBe('12');
    press('Махни тишината на Част 1, 0:12');
    press('Махни тишината на Част 2, 0:01');
    expect(screen.getByText('Още нищо не е заглушено.')).toBeTruthy();
    await nextToEnd();
    expect(told().muted.flatMap(({ moments }) => moments)).toEqual([]);
  });

  it('has an end, and may be refused by the server', async () => {
    const many = Array.from({ length: 100 }, (_, place) => ({
      from: place * 3,
      to: place * 3 + 1,
    }));
    await openIt([many]);
    expect(screen.getByText('Повече места в този запис не се побират.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Тишината започва/u })).toBeNull();
    answer(400, { error: { code: 'bad_request', fields: ['body.muted.0.moments'] } });
    press('Напред');
    expect(await alert()).toBe(
      'Не можем да заглушим това място. Отвори страницата отново и опитай пак.',
    );
  });

  it('waits until we have checked the recording', async () => {
    const item = aboutOthers();
    const files = item.files.map((file) => ({ ...file, state: 'arrived', views: ['original'] }));
    await openRecording({ ...item, files }, END);
    press(`Промени: ${HEADING}`);
    expect(await screen.findByText('Ще можеш да заглушаваш, щом проверим записа.')).toBeTruthy();
    await nextToEnd();
  });
});
