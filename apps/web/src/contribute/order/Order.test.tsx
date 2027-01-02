// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { answer, asked, fill, press, startAfresh, unfold } from '../../../tests/answers.ts';
import { DRAFT, EMPTY, ID, TOLD, WHOLE, open } from '../../../tests/telling.tsx';

const [ONE, TWO, THREE] = ['1', '2', '3'].map((end) => `${ID.slice(0, -1)}${end}`);
const sheet = (id = '', more: object = {}) => ({
  ...{ id, type: 'image/jpeg', size: 9, state: 'ready', hidden: [], muted: [] },
  ...{ views: ['medium', 'original'], ...more },
});
const SHEETS = [sheet(ONE), sheet(TWO), sheet(THREE)];
const LETTER = { ...DRAFT, facts: { ...EMPTY, kind: 'document' }, files: SHEETS };

beforeEach(startAfresh);

const shown = () => screen.getByRole('img').getAttribute('src');
const view = (id = '') => `/api/v1/archive/files/${id}/views/medium`;
const ORDER = `PUT /api/v1/archive/items/${ID}/order`;
const PLACE = /Която по ред да бъде/u;

describe('the order of pages that came one by one', () => {
  it('takes the page that somebody sees to another place', async () => {
    await open(LETTER, 'Какво е това?');
    press('Предишна страница');
    expect(shown()).toBe(view(THREE));
    unfold('Тази страница не е на мястото си?');
    expect(await screen.findByText('Сега е 3 от 3.')).toBeTruthy();

    answer(200, {});
    fill(PLACE, ' 1 ');
    press('Премести');
    expect(await screen.findByText('Преместена е. Сега е 1 от 3.')).toBeTruthy();
    expect(asked()).toEqual([ORDER, { files: [THREE, ONE, TWO] }]);
    expect(shown()).toBe(view(THREE));
    expect(screen.getByText('Страница 1 от 3')).toBeTruthy();

    press('Следваща страница');
    expect(shown()).toBe(view(ONE));
    expect(screen.queryByText(/Преместена/u)).toBeNull();
    answer(200, {});
    fill(PLACE, '3');
    press('Премести');
    await screen.findByText('Преместена е. Сега е 3 от 3.');
    expect(asked()).toEqual([ORDER, { files: [THREE, TWO, ONE] }]);
  });

  it('asks for a place that there is', async () => {
    await open(LETTER, 'Какво е това?');
    unfold('Тази страница не е на мястото си?');
    await screen.findByText('Сега е 1 от 3.');
    for (const wrong of ['', '0', '4', '1.5', 'края']) {
      fill(PLACE, wrong);
      press('Премести');
      expect(await screen.findByText('Напиши число от 1 до 3.')).toBeTruthy();
    }
    expect(asked()[0]).not.toBe(ORDER);
  });

  it('says why another picture can not be the first, and when it did not work', async () => {
    const album = { ...DRAFT, facts: { ...EMPTY, kind: 'album' }, files: SHEETS };
    await open(album, 'Какво се вижда?');
    unfold('Тази снимка не е на мястото си?');
    await screen.findByText('Сега е 1 от 3.');
    fill(PLACE, '2');
    answer(400, { error: { code: 'bad_request', fields: ['body.first'] } });
    press('Премести');
    expect(await screen.findByText(/^На първата снимка са показани хора/u)).toBeTruthy();

    answer(500, {});
    press('Премести');
    expect(await screen.findByText(/^Не успяхме да я преместим/u)).toBeTruthy();
    expect(shown()).toBe(view(ONE));
  });

  it('begins again with what there is now when the pages are others', async () => {
    await open(LETTER, 'Какво е това?');
    unfold('Тази страница не е на мястото си?');
    await screen.findByText('Сега е 1 от 3.');
    fill(PLACE, '2');
    answer(400, { error: { code: 'bad_request', fields: ['body.files'] } });
    answer(200, { ...LETTER, changedAt: '2027-03-02T08:00:00.000Z', files: SHEETS.slice(0, 2) });
    press('Премести');
    expect(await screen.findByText('Страница 1 от 2')).toBeTruthy();
  });

  it('is offered at the beginning and at the end, and not for one file with many pages', async () => {
    await open({ ...WHOLE, facts: { ...TOLD, kind: 'document' }, files: SHEETS }, 'Готово ли е?');
    expect(screen.getByText('Тази страница не е на мястото си?')).toBeTruthy();
    press('Промени: От кога е?');
    expect(screen.queryByText('Тази страница не е на мястото си?')).toBeNull();
  });

  it('is not offered for a file that has an order of its own', async () => {
    const pdf = sheet(ONE, { type: 'application/pdf', views: ['original'], pages: 3 });
    await open({ ...LETTER, files: [pdf] }, 'Какво е това?');
    expect(screen.getByText('Страница 1 от 3')).toBeTruthy();
    expect(screen.queryByText('Тази страница не е на мястото си?')).toBeNull();
  });
});
