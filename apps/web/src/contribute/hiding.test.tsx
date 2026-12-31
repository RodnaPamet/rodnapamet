// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, answers, fill, press, startAfresh } from '../../tests/answers.ts';
import { DRAFT, FILE, TOLD, WHOLE, choose, kept, next, open } from '../../tests/telling.tsx';

const OTHER = '018f0000-0000-7000-8000-000000000404';
const LIVING = 'Може ли да се познае жив човек?';
const TOUCH = 'Докосни на снимката лицето на всеки, който може да е жив.';
const YES = 'Да, или може би';

const [READY] = DRAFT.files;
const TWO = { ...WHOLE, files: [READY, { ...READY, id: OTHER, views: ['small'] }] };

beforeEach(startAfresh);

async function ask(item: object = WHOLE) {
  await open(item, 'Готово ли е?');
  press(`Промени: ${LIVING}`);
}

/** Touches the picture so many hundredths from its left and from its upper side. */
function touch(x: number, y: number) {
  const picture = screen.getByRole('img');
  const frame = picture.closest('div') ?? picture;
  frame.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  fireEvent.click(picture, { clientX: x, clientY: y });
}

const circles = () => [...document.querySelectorAll('circle')];
const slide = (name: string, value: number) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value: String(value) } });

describe('the question about living people', () => {
  it('lets each face be covered with a touch, and moved', async () => {
    await ask();
    touch(10, 10);
    expect(circles()).toHaveLength(0);
    expect(screen.queryByText(TOUCH)).toBeNull();

    await choose(YES);
    expect(screen.getByText(TOUCH)).toBeTruthy();
    touch(25, 50);
    expect(screen.getByText('Премести кръг 1, докато закрие лицето.')).toBeTruthy();
    slide('Големина', 70);
    slide('Наляво или надясно', 300);
    slide('Нагоре или надолу', 410);
    touch(80, 20);
    const covered = screen.getByRole('list', { name: 'Закрити лица' });
    expect(within(covered).getAllByRole('listitem')).toHaveLength(2);

    const [first] = circles();
    if (first) fireEvent.click(first);
    expect(circles()).toHaveLength(2);
    expect(screen.getByText('Премести кръг 1, докато закрие лицето.')).toBeTruthy();
    press('Готово');
    expect(screen.getByText(TOUCH)).toBeTruthy();

    await next('Готово ли е?');
    expect(kept()).toMatchObject({
      showsLiving: true,
      hidden: [
        {
          file: FILE,
          places: [
            { x: 300, y: 410, radius: 70 },
            { x: 800, y: 200, radius: 70 },
          ],
        },
      ],
    });
    expect(circles()).toHaveLength(2);
    touch(50, 50);
    expect(circles()).toHaveLength(2);
  });

  it('can be answered with the keys alone', async () => {
    await ask();
    await choose(YES);
    press('Сложи кръг в средата на снимката');
    expect(document.activeElement?.textContent).toBe('Премести кръг 1, докато закрие лицето.');
    press('Готово');
    expect(document.activeElement?.textContent).toBe('Сложи кръг в средата на снимката');
    press('Премести кръг 1');
    expect(document.activeElement?.textContent).toBe('Премести кръг 1, докато закрие лицето.');
    press('Махни този кръг');
    expect(document.activeElement?.textContent).toBe('Сложи кръг в средата на снимката');
    expect(screen.getByText('Още нищо не е закрито.')).toBeTruthy();
  });

  it('is not answered with a yes before a face is covered', async () => {
    await ask();
    await choose(YES);
    press('Напред');
    expect(await screen.findByText(/Закрий поне едно лице/u)).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Сложи кръг в средата на снимката');
    touch(50, 50);
    await choose('Не');
    expect(circles()).toHaveLength(0);
    await next('Готово ли е?');
    expect(kept()).toMatchObject({ showsLiving: false, hidden: [] });
  });

  it('covers no more faces than we keep', async () => {
    const places = Array.from({ length: 150 }, (_, x) => ({ x, y: 500, radius: 10 }));
    await ask({
      ...{ ...WHOLE, facts: { ...TOLD, showsLiving: true } },
      files: [{ ...READY, hidden: places }],
    });
    expect(circles()).toHaveLength(150);
    touch(90, 90);
    expect(circles()).toHaveLength(150);
  });

  it('is asked about each picture of the item', async () => {
    await ask(TWO);
    await choose(YES);
    expect(screen.getByText('Снимка 1 от 2')).toBeTruthy();
    touch(50, 50);
    press('Следваща снимка');
    expect(screen.getByRole('img').getAttribute('src')).toBe(
      `/api/v1/archive/files/${OTHER}/views/small`,
    );
    expect(circles()).toHaveLength(0);
    touch(20, 20);
    press('Предишна снимка');
    press('Предишна снимка');
    expect(screen.getByText('Снимка 2 от 2')).toBeTruthy();
    await next('Готово ли е?');
    expect(kept().hidden).toEqual([
      { file: FILE, places: [{ x: 500, y: 500, radius: 40 }] },
      { file: OTHER, places: [{ x: 200, y: 200, radius: 40 }] },
    ]);
  });

  it('is not asked about a photograph from before anybody was born who may be alive', async () => {
    await open({ ...WHOLE, facts: { ...TOLD, title: null } }, 'Какво се вижда?');
    fill(/Кратко заглавие/u, 'Сватба');
    await next('Кога е било?');
    fill(/с твои думи/u, '1890');
    await next('Къде е било?');
    expect(kept()).toMatchObject({ showsLiving: false, hidden: [] });
    expect(screen.getByText('Въпрос 3 от 6')).toBeTruthy();
    await next('Кой е на снимката?');
    await next('За кого изпращаш снимката?');
    await next('Чия е снимката?');
    await next('Готово ли е?');
    expect(screen.queryByText(LIVING)).toBeNull();

    press('Промени: Кога е било?');
    fill(/с твои думи/u, '1980');
    await next('Къде е било?');
    expect(kept()).toMatchObject({ showsLiving: null });
    expect(screen.getByText('Въпрос 3 от 7')).toBeTruthy();
  });
});

describe('a photograph that is being checked', () => {
  const wait = (time: number) => act(() => vi.advanceTimersByTimeAsync(time));
  const ARRIVED = { ...WHOLE, files: [{ ...READY, state: 'arrived', views: [] }] };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('comes by itself, and nothing that somebody is answering is lost', async () => {
    await ask(ARRIVED);
    fireEvent.click(screen.getByLabelText(YES));
    expect(screen.getByText(/Още проверяваме снимката/u)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();

    answer(503, {});
    await wait(3000);
    answer(200, ARRIVED);
    await wait(6000);
    answer(200, WHOLE);
    await wait(12_000);
    expect(await screen.findByRole('img')).toBeTruthy();
    expect(screen.getByText(TOUCH)).toBeTruthy();
    const asked = answers.mock.calls.length;
    await wait(60_000);
    expect(answers.mock.calls).toHaveLength(asked);
  });

  it('does not hold up the questions', async () => {
    await ask(ARRIVED);
    fireEvent.click(screen.getByLabelText(YES));
    await next('Готово ли е?');
    expect(kept()).toMatchObject({ showsLiving: true, hidden: [] });
  });
});
