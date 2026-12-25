// @vitest-environment jsdom
import type { FoundPlace, FoundPlaces } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addresses, answer, answers, startAfresh } from '../../tests/answers.ts';
import type { Locale } from '../i18n/routing.ts';
import { FindPlace } from './FindPlace.tsx';
import { pickerWords } from './picker-words.ts';
import { PlacePicker } from './PlacePicker.tsx';

const FROM = '/api/v1/places';
const IZGREV: FoundPlace = {
  ...{ id: '12', name: 'Изгрев', nameLatin: 'Izgrev', kind: 'village', status: 'existing' },
  municipality: { name: 'Благоевград', nameLatin: 'Blagoevgrad' },
  region: { name: 'Благоевград', nameLatin: 'Blagoevgrad' },
  ...{ country: 'BG', foundBy: null },
};
const MONTANA: FoundPlace = {
  ...{ id: '3058', name: 'Монтана', nameLatin: 'Montana', kind: 'town', status: 'existing' },
  municipality: { name: 'Монтана', nameLatin: 'Montana' },
  region: { name: 'Монтана', nameLatin: 'Montana' },
  country: 'BG',
  foundBy: { name: 'Фердинанд', kind: 'former' },
};
const KOSTANTSA: FoundPlace = {
  ...{ id: '10400', name: 'Кюстенджа', nameLatin: 'Kyustendzha', kind: 'town' },
  status: 'existing',
  municipality: { name: 'Констанца', nameLatin: 'Constanța' },
  region: { name: 'Северна Добруджа', nameLatin: 'Northern Dobrudzha' },
  country: 'RO',
  foundBy: { name: 'Constanța', kind: 'foreign' },
};
const ZAGORICHANI: FoundPlace = {
  ...{ id: '11059', name: 'Загоричани', nameLatin: 'Zagorichani', kind: 'village' },
  ...{ status: 'abandoned', municipality: null, region: null, country: null, foundBy: null },
};

const picked = vi.fn();
const box = () => screen.getByRole('combobox');
const write = (typed: string) => fireEvent.change(box(), { target: { value: typed } });
const said = () => screen.getByRole('status').textContent;
const options = () => screen.queryAllByRole('option').map(({ textContent }) => textContent);
const until = (words: string) =>
  vi.waitFor(() => {
    expect(said()).toBe(words);
  });
const found = (places: FoundPlace[], hasMore = false) =>
  answer(200, { places, hasMore } satisfies FoundPlaces);
const showPicker = (locale: Locale = 'bg') =>
  render(<PlacePicker from={FROM} locale={locale} words={pickerWords(locale)} onPick={picked} />);

beforeEach(() => {
  startAfresh();
  picked.mockReset();
});

describe('choosing a place', () => {
  it('asks once somebody has stopped typing, and shows what tells the places apart', async () => {
    showPicker();
    found([IZGREV, MONTANA]);
    write('из');
    write(' изгрев ');
    expect(said()).toBe('Търсим…');
    await until('2 места.');
    expect(addresses()).toEqual([`${FROM}?typed=%D0%B8%D0%B7%D0%B3%D1%80%D0%B5%D0%B2`]);
    expect(options()).toEqual([
      'Изгрев село, община Благоевград, област Благоевград',
      'Монтана по-рано Фердинанд, град, община Монтана, област Монтана',
    ]);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('says where a place abroad belonged and where it lies today', async () => {
    showPicker();
    found([KOSTANTSA, ZAGORICHANI], true);
    write('co');
    await until('Първите 2 места. Допиши името или добави областта.');
    expect(options()).toEqual([
      'Кюстенджа чуждо име Constanța, град, окръг Констанца, Северна Добруджа, днес в Румъния',
      'Загоричани някогашно селище',
    ]);
  });

  it('works in English too', async () => {
    showPicker('en');
    found([MONTANA]);
    write('Ferdinand');
    await until('One place.');
    expect(options()).toEqual([
      'Montana formerly Фердинанд, town, Montana municipality, Montana region',
    ]);
  });

  it('hands over the place that was picked, and says which one it is', async () => {
    showPicker();
    found([IZGREV, MONTANA]);
    write('мон');
    await until('2 места.');
    fireEvent.click(screen.getByText('Монтана'));
    expect(picked.mock.calls).toEqual([[MONTANA]]);
    expect(box()).toHaveProperty('value', 'Монтана');
    expect(said()).toBe('Монтана, по-рано Фердинанд, град, община Монтана, област Монтана');
    expect(options()).toEqual([]);
    // It is not searched for once more, but whatever is typed next is.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(answers).toHaveBeenCalledTimes(1);
    found([IZGREV]);
    write('Изг');
    expect(options()).toEqual([]);
    await until('Едно място.');
  });

  it('asks nothing for a single letter, and forgets what was found before', async () => {
    showPicker();
    found([IZGREV]);
    write('изг');
    await until('Едно място.');
    write('и');
    expect([said(), options()]).toEqual(['', []]);
    write('ил');
    expect([said(), options()]).toEqual(['Търсим…', []]);
  });

  it('takes the place back once its name is changed, and says so once', async () => {
    showPicker();
    found([MONTANA]);
    write('мон');
    await until('Едно място.');
    fireEvent.keyDown(box(), { key: 'Enter' });
    write('Монтан');
    write('Монта');
    expect(picked.mock.calls).toEqual([[MONTANA], [null]]);
  });

  it('keeps the list while the next letters are looked up, but Enter waits for the answer', async () => {
    showPicker();
    found([IZGREV]);
    write('изг');
    await until('Едно място.');
    found([MONTANA]);
    write('мон');
    expect(options()).toHaveLength(1);
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(picked).not.toHaveBeenCalled();
    await until('Едно място.');
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(picked.mock.calls).toEqual([[MONTANA]]);
  });

  it('passes over an answer that comes after the next question', async () => {
    showPicker();
    const late = Promise.withResolvers<Response>();
    answers.mockReturnValueOnce(late.promise);
    write('изг');
    await vi.waitFor(() => {
      expect(answers).toHaveBeenCalled();
    });
    found([MONTANA]);
    write('мон');
    await until('Едно място.');
    late.resolve(Response.json({ places: [IZGREV, IZGREV], hasMore: false }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(options()).toHaveLength(1);
    expect(said()).toBe('Едно място.');
  });

  it.each([
    [200, { places: [], hasMore: false }, 'Не намерихме такова място.'],
    [400, { error: { code: 'bad_request', fields: ['typed'] } }, 'Не намерихме такова място.'],
    [429, {}, 'Търсенето не отговори. Опитай пак след малко.'],
    [500, {}, 'Търсенето не отговори. Опитай пак след малко.'],
  ])('says what is wrong after answer %i', async (status, body, words) => {
    showPicker();
    answer(status, body);
    write('няма');
    await until(words);
    expect(options()).toEqual([]);
  });
});

it('leads to the page of the place', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...location, assign });
  const folders = { town: '/en/town', village: '/en/village' };
  render(<FindPlace from={FROM} locale="en" words={pickerWords('en')} folders={folders} />);
  for (const place of [MONTANA, IZGREV]) {
    found([place]);
    write(place.nameLatin);
    await until('One place.');
    fireEvent.keyDown(box(), { key: 'Enter' });
  }
  expect(assign.mock.calls).toEqual([['/en/town/3058'], ['/en/village/12']]);
  vi.unstubAllGlobals();
});
