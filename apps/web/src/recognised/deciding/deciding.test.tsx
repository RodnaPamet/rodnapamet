// @vitest-environment jsdom
import type { OpenedRecognition, Recognitions, RecognitionsToDecide } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as page from '../../../app/[locale]/ekip/pochinali/page.tsx';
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
import type { Locale } from '../../i18n/locales.ts';
import { ToAnswer } from './ToAnswer.tsx';

beforeEach(startAfresh);

const ID = '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b05';
const OTHER = '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b06';
const ITEM = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80';
const item = { id: ITEM, kind: 'photo', title: 'Жътва край реката' } as const;
const RECOGNISED: Recognitions['recognitions'][number] = {
  ...{ id: ID, name: 'Донка Примерова', bornIn: 1901, diedIn: null, x: 250, y: 400, item },
  knownFrom: 'relative',
};
const EMPTY = { recognitions: [], next: null };

const factsShown = () => screen.getAllByRole('definition').map(({ textContent }) => textContent);
const sent = (time: number): unknown =>
  JSON.parse(answers.mock.calls.at(time)?.[1]?.body as string);

describe('whoever has brought the picture', () => {
  const onStale = vi.fn();
  const enter = async (recognitions: Recognitions['recognitions'], language: Locale = 'bg') => {
    answer(200, { recognitions, next: null });
    const paths = {
      ...{ recognised: '/all', answer: '/all/{id}/answer' },
      ...{ views: '/{id}/first', items: '/arhiv' },
    };
    show(<ToAnswer again="Опитай пак" {...{ paths, language, onStale }} />, language);
    await waitFor(() => {
      expect(screen.queryByText(/^(Четем|Reading)/)).toBeNull();
    });
  };

  it('sees where somebody stands and who that is', async () => {
    await enter([RECOGNISED, { ...RECOGNISED, id: OTHER, name: 'Генчо Примеров', diedIn: 1950 }]);
    expect(addresses()).toEqual(['/all?']);
    const [picture] = screen.getAllByRole('img', { name: 'Жътва край реката' });
    expect(picture?.getAttribute('src')).toBe(`/${ITEM}/first`);
    expect(factsShown().slice(0, 5)).toEqual([
      ...['Донка Примерова', '1901', 'не е казана', '„От рода ми е“', 'Жътва край реката'],
    ]);
    expect(factsShown()[7]).toBe('1950');
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it.each([
    { button: 'Вярно е: Донка Примерова', isRight: true, says: /Сега го проверява нашият екип/ },
    { button: 'Не е вярно: Донка Примерова', isRight: false, says: /Няма да го добавим/ },
  ])('says "$button"', async ({ button, isRight, says }) => {
    await enter([RECOGNISED, { ...RECOGNISED, id: OTHER, name: 'Генчо Примеров' }]);
    answer(200, {});
    press(button);
    await screen.findByText(says);
    expect(asked()).toEqual([`POST /all/${ID}/answer`, { isRight }]);
    expect(screen.queryByText('Донка Примерова')).toBeNull();
    expect(screen.getByText('Генчо Примеров')).toBeTruthy();
    // The buttons are gone, so the focus is on what is around them.
    expect(document.activeElement?.textContent).toContain('Генчо Примеров');
  });

  it('may have nobody to answer', async () => {
    await enter([], 'en');
    expect(screen.getByText('Nobody waits for your answer.')).toBeTruthy();
  });

  it('hears when it is decided already', async () => {
    await enter([{ ...RECOGNISED, item: { ...item, title: null } }]);
    expect(screen.getByRole('link', { name: 'Без заглавие' })).toBeTruthy();
    answer(404);
    press('Вярно е: Донка Примерова');
    expect(await alert()).toBe('Вече не чака отговор.');
    answer(401);
    press('Вярно е: Донка Примерова');
    await waitFor(() => {
      expect(onStale).toHaveBeenCalledOnce();
    });
  });
});

describe('our team', () => {
  const LIST = '/api/v1/staff/recognitions';
  const WAITS: RecognitionsToDecide['recognitions'][number] = { id: ID, item, isAgreed: true };
  const OPENED: OpenedRecognition = { ...RECOGNISED, isAgreed: false };
  const enter = async (recognitions: RecognitionsToDecide['recognitions'] = [WAITS]) => {
    answer(200, { roles: ['moderator'] });
    answer(200, { deaths: [], next: null });
    answer(200, { recognitions, next: null });
    show(<page.default />);
    await waitFor(() => {
      expect(addresses()).toHaveLength(3);
      expect(screen.queryByText('Четем списъка…')).toBeNull();
    });
  };
  const open = async () => {
    await enter();
    answer(200, OPENED);
    press('Отвори разпознатия в „Жътва край реката“');
    await screen.findByText('Донка Примерова');
  };

  it('sees whether whoever gave the picture agrees, and no name', async () => {
    const untitled = { ...item, title: null };
    await enter([WAITS, { id: OTHER, item: untitled, isAgreed: false }]);
    const [first, second] = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(first).toContain('Жътва край рекатаКойто е дал снимката, е съгласен.');
    expect(second).toContain('Без заглавиеКойто е дал снимката, не е отговорил.');
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('may have nobody to decide about', async () => {
    await enter([]);
    expect(screen.getByText('Никой не чака решение.')).toBeTruthy();
  });

  it('opens one of them, and everything stands there', async () => {
    await open();
    expect(asked()).toEqual([`POST ${LIST}/${ID}/openings`]);
    expect(factsShown()).toEqual([
      ...['Донка Примерова', '1901', 'не е казана', '„От рода ми е“', 'Жътва край реката'],
      'Който е дал снимката, не е отговорил.',
    ]);
    const picture = screen.getByRole('img', { name: 'Жътва край реката' });
    expect(picture.getAttribute('src')).toBe(`/api/v1/archive/items/${ITEM}/pages/1/views/medium`);
    expect(await accessibilityProblems(document.body)).toEqual([]);
    answer(200, EMPTY);
    press('Към целия списък');
    await screen.findByText('Никой не чака решение.');
  });

  it('confirms that they have died', async () => {
    await open();
    fill('Откъде го знаеш', 'known');
    answer(200, {});
    answer(200, EMPTY);
    press('Потвърди');
    await screen.findByText('Потвърдено е. Името вече се вижда.');
    await screen.findByText('Никой не чака решение.');
    expect(addresses().at(-2)).toBe(`${LIST}/${ID}/decision`);
    expect(sent(-2)).toEqual({ isConfirmed: true, knownFrom: 'known' });
  });

  it('hears that it cannot be added any more', async () => {
    await open();
    fill('Откъде го знаеш', 'known');
    answer(409);
    press('Потвърди');
    expect(await alert()).toContain('няма място за повече имена');
  });

  it('does not add them', async () => {
    await open();
    answer(200, {});
    answer(200, EMPTY);
    press('Не го добавяй');
    await screen.findByText(/^Няма да го добавим/);
    await screen.findByText('Никой не чака решение.');
    expect(sent(-2)).toEqual({ isConfirmed: false });
  });
});
