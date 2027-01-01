// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { addresses, answer, answers, fill, press, startAfresh } from '../../../tests/answers.ts';
import {
  ANA,
  ana,
  DONKA,
  donka,
  named,
  openRecording,
  SILENT,
  TALK,
  told,
} from '../../../tests/recordings.tsx';
import { choose, ID, next } from '../../../tests/telling.tsx';

const END = 'Готово ли е?';
const WHO = 'Кой говори?';
const CONSENT = 'Кой е съгласен?';
const RELATION = 'Каква е връзката ви?';
const TRYAVNA = {
  ...{ id: '11', name: 'Трявна', nameLatin: 'Tryavna', kind: 'town', status: 'existing' },
  municipality: { name: 'Трявна', nameLatin: 'Tryavna' },
  region: { name: 'Габрово', nameLatin: 'Gabrovo' },
  ...{ country: 'BG', foundBy: null },
};

beforeEach(startAfresh);

type Talk = Parameters<typeof named>[0];

async function ask(interview: Talk = { ...SILENT, form: 'talk' }) {
  await openRecording(named(interview), END);
  press(`Промени: ${WHO}`);
  await screen.findByRole('heading', { name: WHO });
}

/** Keeps what stands in the fields, and hears what the server knows after that. */
function keep(button: string, interview: Talk = TALK) {
  answer(200);
  answer(200, named(interview));
  press(button);
}

const list = () => screen.findByRole('list', { name: 'Хора, които говорят' });

describe('whoever speaks in a recording', () => {
  it('is added with what we have to know about them', async () => {
    await ask();
    expect(screen.getByText('Още никой не е добавен.')).toBeTruthy();
    press('Добави човека');
    expect(await screen.findByText('Избери каква е връзката ви.')).toBeTruthy();
    expect(screen.getByText('Напиши името, без ЕГН.')).toBeTruthy();

    fill(RELATION, 'grandparent');
    fill(/Как се казва\?/u, 'баба Донка');
    await choose('Да');
    fill(/На колко години/u, 'стара');
    press('Добави човека');
    expect(await screen.findByText(/^Напиши възрастта с цифри/u)).toBeTruthy();
    fill(/На колко години/u, '84');
    expect(screen.queryByLabelText(/Починала или починал/u)).toBeNull();
    answer(200, { places: [TRYAVNA], hasMore: false });
    fill(/От кое село или град е/u, 'трявна');
    const found = await screen.findByRole('listbox', undefined, { timeout: 3000 });
    fireEvent.click(within(found).getByRole('option'));
    expect(await screen.findByText('Трявна', { selector: 'b' })).toBeTruthy();
    await choose(/^С възраст и област/u);
    keep('Добави човека');
    expect(within(await list()).getByText('баба Донка')).toBeTruthy();
    expect(told().speakers).toEqual([
      {
        ...{ id: expect.any(String) as string, name: 'баба Донка', declared: 'living', age: 84 },
        ...{ relation: 'grandparent', home: '11', shownAs: 'age', bornIn: null, diedIn: null },
      },
    ]);
    expect(screen.getByLabelText<HTMLInputElement>(/Как се казва\?/u).value).toBe('');
    expect(addresses().at(-1)).toBe(`/api/v1/account/items/${ID}`);
  });

  it('may be the contributor, who is alive without a question', async () => {
    await ask();
    fill(RELATION, 'self');
    expect(screen.queryByText('Жив ли е този човек?')).toBeNull();
    fill(/Как се казва\?/u, 'Ана');
    answer(200);
    answer(200, named(TALK));
    await next(CONSENT);
    expect(told().speakers[0]).toMatchObject({
      ...{ relation: 'self', declared: 'living', age: null, home: null, shownAs: 'initials' },
    });
  });

  it('may have died, and then we ask for the years', async () => {
    await ask();
    fill(RELATION, 'great_grandparent');
    fill(/Как се казва\?/u, 'дядо Петко');
    await choose('Не');
    expect(screen.queryByText(/^Как да стои на сайта/u)).toBeNull();
    fill(/Родена или роден през/u, '1903');
    fill(/Починала или починал/u, 'отдавна');
    press('Добави човека');
    expect(await screen.findByText(/^Напиши година след раждането/u)).toBeTruthy();
    fill(/Починала или починал/u, '1990');
    fill(/Родена или роден през/u, '03');
    press('Добави човека');
    expect(await screen.findByText('Напиши година като 1903.')).toBeTruthy();
    fill(/Родена или роден през/u, '1903');
    answer(400, { error: { code: 'bad_request', fields: ['body.speakers.0.diedIn'] } });
    press('Добави човека');
    expect(await screen.findByText(/^Напиши година след раждането/u)).toBeTruthy();
    keep('Добави човека');
    await list();
    expect(told().speakers[0]).toMatchObject({
      ...{ declared: 'deceased', bornIn: 1903, diedIn: 1990, shownAs: 'initials' },
    });
  });

  it('can be told anew, and keeps their number', async () => {
    await ask({
      ...TALK,
      homes: [{ id: '11', name: 'Трявна' }],
      speakers: [
        { who: { ...donka, settlement: '11', bornIn: 1940 }, consent: null },
        { who: ana, consent: null },
      ],
    } as unknown as Talk);
    press('Промени баба Донка');
    expect(screen.getByRole('heading', { name: 'Промени баба Донка' })).toBe(
      document.activeElement,
    );
    expect(screen.getByLabelText<HTMLInputElement>(/На колко години/u).value).toBe('84');
    press('Махни мястото');
    expect(screen.getByRole('combobox', { name: /От кое село/u })).toBeTruthy();
    fill(/На колко години/u, '85');
    keep('Запази промяната');
    await screen.findByRole('button', { name: 'Добави човека' });
    expect(told().speakers.map(({ id, age, home }) => [id, age, home])).toEqual([
      [DONKA, 85, null],
      [ANA, 30, null],
    ]);
    expect(told().speakers[0]?.bornIn).toBe(1940);
  });

  it('can be taken out again, also while they stand in the fields', async () => {
    await ask(TALK);
    press('Промени Ана');
    press('Махни баба Донка');
    expect(screen.getByRole('heading', { name: 'Промени Ана' })).toBeTruthy();
    press('Махни Ана');
    expect(screen.getByRole('heading', { name: 'Добави човек' })).toBeTruthy();
    expect(screen.getByText('Още никой не е добавен.')).toBeTruthy();
    answer(200);
    answer(200, named({ ...TALK, speakers: [] }));
    await next(CONSENT);
    expect(told().speakers).toEqual([]);
    expect(screen.getByText('Първо добави хората, които говорят.')).toBeTruthy();
    expect(answers.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1);
  });

  it('may be one of six at most', async () => {
    const speakers = [1, 2, 3, 4, 5, 6].map((number) => ({
      who: {
        ...donka,
        id: `${DONKA.slice(0, -1)}${String(number)}`,
        name: `баба ${String(number)}`,
      },
      consent: null,
    }));
    await ask({ ...TALK, speakers });
    expect(screen.getByText('Повече хора не се побират в един запис.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Добави човека' })).toBeNull();
    press('Промени баба 3');
    expect(screen.getByRole('button', { name: 'Запази промяната' })).toBeTruthy();
    press('Махни баба 3');
    expect(screen.getByRole('button', { name: 'Добави човека' })).toBeTruthy();
  });

  it('who has no place in the list is still asked about', async () => {
    await ask({ ...TALK, speakers: [{ who: { ...donka, settlement: '99' }, consent: null }] });
    press('Промени баба Донка');
    expect(screen.getByRole('button', { name: 'Махни мястото' })).toBeTruthy();
    fill(RELATION, '');
    press('Запази промяната');
    expect(await screen.findByText('Избери каква е връзката ви.')).toBeTruthy();
  });
});
