// @vitest-environment jsdom
import type { OpenedReview } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addresses,
  alert,
  answer,
  asked,
  fill,
  press,
  startAfresh,
  unfold,
} from '../../../tests/answers.ts';
import { BOOK, FILE, ID, LIST, PHOTO, SECOND_FILE, TALK } from '../../../tests/reviewed.ts';
import { openReview } from '../../../tests/reviewing.tsx';

const COVERS = `POST ${LIST}/${ID}/covers`;
const PICTURES = 'Закрий нещо на снимката';
const SOUND = 'Заглуши част от записа';
const WORKING = 'Подготвяме файловете. Дотогава не може да се публикува.';
const FIRST_TEXT = { text: 'Родена съм в Белица.', isChecked: true };
const UNDER_US = { at: '2026-12-22T07:30:00.000Z', reasons: ['living_person'] } as const;

beforeAll(teachDialogs);
beforeEach(() => {
  startAfresh();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
});

const part = (title: string) => {
  const box = screen.getByText(title, { selector: 'summary, summary *' }).closest('details');
  if (!box) throw new Error(`Nothing is called ${title}.`);
  return within(box);
};
const choose = (title: string) => {
  const [first] = part(title).getAllByRole('radio');
  if (first) fireEvent.click(first);
};
/** Touches the large picture so many hundredths from its left and from its upper side. */
function touch(x: number, y: number) {
  const picture = part(PICTURES).getByRole('img');
  const frame = picture.closest('div') ?? picture;
  frame.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  fireEvent.click(picture, { clientX: x, clientY: y });
}
const playsAt = (second: number) => {
  const sound = [...document.querySelectorAll('audio')].at(-1);
  if (!sound) throw new Error('There is no sound.');
  sound.currentTime = second;
  fireEvent.timeUpdate(sound);
};

describe('a face that our team covers itself', () => {
  it('lies under a circle of the picture that everybody would see', async () => {
    await openReview(PHOTO);
    unfold(PICTURES);
    await part(PICTURES).findByRole('img');
    expect(part(PICTURES).getByRole('img').getAttribute('src')).toBe(
      `${LIST}/${ID}/files/${FILE}/views/medium`,
    );
    touch(25, 50);
    fill('Големина', '70');
    press('Готово');
    fill('Коя снимка?', SECOND_FILE);
    expect(part(PICTURES).getByText('Закрито и на: Снимка 1 от 2.')).toBeTruthy();
    press('Сложи кръг в средата на снимката');
    choose(PICTURES);
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(200);
    answer(200, { ...PHOTO, covered: UNDER_US, isInWork: true });
    press('Закрий за всички');
    expect(
      await screen.findByText('Запазено е. След малко снимката ще е закрита и за теб.'),
    ).toBeTruthy();
    expect(await screen.findByText(WORKING, { selector: '[role="status"]' })).toBeTruthy();
    expect(addresses().slice(-2)).toEqual([`${LIST}/${ID}/covers`, `${LIST}/${ID}`]);
    expect(screen.getByText('Закрито от нас на 22 декември 2026 г.')).toBeTruthy();
    expect(screen.queryByText(PICTURES)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Публикувай' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Върни го' })).toBeTruthy();

    answer(200, { ...PHOTO, covered: UNDER_US });
    press('Виж дали е готово');
    expect(await screen.findByText(PICTURES)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Публикувай' })).toBeTruthy();
  });

  it('is sent with every new circle and the reason', async () => {
    await openReview({ ...PHOTO, files: PHOTO.files.slice(0, 1) });
    unfold(PICTURES);
    await part(PICTURES).findByRole('img');
    expect(screen.queryByLabelText('Коя снимка?')).toBeNull();
    choose(PICTURES);
    press('Закрий за всички');
    expect(await screen.findByText(/^Провери кръговете/u)).toBeTruthy();
    touch(25, 50);
    answer(400, { error: { code: 'bad_request', fields: ['body.hidden'] } });
    press('Закрий за всички');
    await waitFor(() => {
      expect(asked()).toEqual([
        COVERS,
        {
          ...{ hidden: [{ file: FILE, places: [{ x: 250, y: 500, radius: 40 }] }], muted: [] },
          reason: 'living_person',
        },
      ]);
    });
    expect(await alert()).toMatch(/^Провери кръговете/u);
    answer(409, { error: { code: 'conflict' } });
    press('Закрий за всички');
    expect(await screen.findByText(/^Сега не може\. Може би/u)).toBeTruthy();
  });

  it('cannot be in a PDF, whose places do not say on which page they are', async () => {
    await openReview(BOOK);
    unfold(PICTURES);
    await part(PICTURES).findByRole('img');
    expect(screen.queryByLabelText('Коя снимка?')).toBeNull();
    expect(part(PICTURES).getByRole('img').getAttribute('src')).toBe(
      `${LIST}/${ID}/files/${SECOND_FILE}/views/medium`,
    );
  });

  it('has no place where there is only a PDF', async () => {
    await openReview({ ...BOOK, files: BOOK.files.slice(0, 1) });
    expect(screen.queryByText(PICTURES)).toBeNull();
  });
});

describe('a moment that our team mutes itself', () => {
  const open = async (about: Partial<OpenedReview> = {}) => {
    await openReview({ ...TALK, ...about }, FIRST_TEXT);
    unfold(SOUND);
    await screen.findByText(/^Заглуши място/u);
  };

  it('is from one place of the player to another', async () => {
    await open();
    choose(SOUND);
    press('Заглуши за всички');
    expect(await screen.findByText('Провери местата. Поне едно трябва да е ново.')).toBeTruthy();
    playsAt(12.9);
    press('Тишината започва на Част 1, 0:12');
    playsAt(20);
    press('Заглуши за всички');
    expect(
      await screen.findByText(
        'Тишината, която започва на Част 1, 0:12, още не е добавена. Добави я или я остави.',
      ),
    ).toBeTruthy();
    press('Добави тишината от Част 1, 0:12 до 0:21');
    expect(screen.queryByText(/^Начало:/u)).toBeNull();
    press('Чуй мястото на Част 1, 0:12');
    expect(part(SOUND).getByLabelText<HTMLInputElement>('Място в записа').value).toBe('12');
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(200);
    answer(200, { ...TALK, covered: UNDER_US });
    answer(200, FIRST_TEXT);
    press('Заглуши за всички');
    await waitFor(() => {
      expect(addresses()).toContain(`${LIST}/${ID}/covers`);
    });
    expect(
      await screen.findByText('Запазено е. След малко чуй горе как ще звучи на сайта.'),
    ).toBeTruthy();
  });

  it('may be left before it is added, and is named when the server refuses it', async () => {
    await open();
    playsAt(30);
    press('Тишината започва на Част 1, 0:30');
    press('Не заглушавай тук');
    expect(screen.queryByText(/^Начало:/u)).toBeNull();
    press('Тишината започва на Част 1, 0:30');
    playsAt(31);
    press('Добави тишината от Част 1, 0:30 до 0:32');
    choose(SOUND);
    answer(400, { error: { code: 'bad_request', fields: ['body.muted.0.moments'] } });
    press('Заглуши за всички');
    await waitFor(() => {
      expect(asked()).toEqual([
        COVERS,
        {
          ...{ hidden: [], muted: [{ file: FILE, moments: [{ from: 30, to: 32 }] }] },
          reason: 'living_person',
        },
      ]);
    });
    expect(await alert()).toBe('Провери местата. Поне едно трябва да е ново.');
  });

  it('needs a recording that we have prepared', async () => {
    await openReview({ ...TALK, files: [] });
    unfold(SOUND);
    expect(part(SOUND).queryByText(/^Заглуши място/u)).toBeNull();
  });
});
