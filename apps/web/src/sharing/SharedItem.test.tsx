// @vitest-environment jsdom
import type { SharedItemPage } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import Page from '../../app/[locale]/spodeleno/page.tsx';
import { addresses, alert, answer, asked, press, startAfresh } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import type { Locale } from '../i18n/routing.ts';

type Private = Extract<SharedItemPage, { isPublic: false }>;
type Item = Private['item'];

const LINK = '0197f1f0-0000-7000-8000-0000000000b1';
const SECRET = 'Aa-_'.padEnd(43, '9');
const HERE = `/api/v1/shared-items/${LINK}`;

const COMMON = {
  ...{ title: 'Жътва край реката', description: null, dated: null, date: null },
  ...{ institution: null, source: null, language: null, mentions: [] },
};
const PHOTO: Item = {
  ...{ ...COMMON, kind: 'photo', rights: 'own_work' },
  pictures: [{ first: 1, pages: 1, width: 2400, height: 1800 }],
};
const TALK: Item = {
  ...{ ...COMMON, kind: 'audio', rights: 'own_work', title: 'Разговор за мелницата' },
  ...{ form: 'talk', story: null, isMuted: true, chapters: [] },
  speakers: [{ id: 's1', name: 'Донка Примерова', age: 81, settlement: '12' }],
  sounds: [{ seconds: 61, wave: [0, 120, 255] }],
};
const VILLAGE = { id: '12', name: 'Белица', kind: 'village', municipality: 'Трявна' } as const;

const shared = (about: Partial<Private> = {}): SharedItemPage => ({
  ...{ isPublic: false, item: PHOTO, places: [], homes: [], ...about },
});

/** Comes with a link from a message. */
const comeWith = (behind: string, locale: Locale = 'bg') => {
  history.replaceState(null, '', behind);
  return show(<Page />, locale);
};
/** Comes back to what one has opened before. */
const comeBack = async (page: SharedItemPage, locale: Locale = 'bg') => {
  answer(200, page);
  const shown = comeWith(`?link=${LINK}`, locale);
  if (!page.isPublic) await screen.findByRole('heading', { name: page.item.title });
  return shown;
};

// They come on their own once they are needed. The tests do not wait for that.
beforeAll(async () => {
  await import('../item/Pictures.tsx');
  await import('../item/Listening.tsx');
});
beforeEach(startAfresh);

describe('whoever comes with a link', () => {
  test('is told what opening it means, and nothing is opened before they want to', async () => {
    comeWith(`#${SECRET}`);
    await screen.findByText(/^Връзката е само за един човек\./u);
    await screen.findByRole('button', { name: 'Отвори записа' });
    expect(addresses()).toEqual([]);
  });

  test('opens it, and its secret is gone from the address', async () => {
    comeWith(`#${SECRET}`);
    answer(200, { id: LINK });
    answer(200, shared());
    press('Отвори записа');
    press('Отваряме го…');
    await screen.findByRole('heading', { name: 'Жътва край реката' });
    expect(addresses()).toEqual(['/api/v1/shared-items', HERE]);
    expect(location.search).toBe(`?link=${LINK}`);
    expect(location.hash).toBe('');
  });

  test('sends nothing but the secret', async () => {
    comeWith(`#${SECRET}`);
    answer(404);
    press('Отвори записа');
    await alert();
    expect(asked()).toEqual(['POST /api/v1/shared-items', { token: SECRET }]);
  });

  test.each(['', '#', `#${SECRET}x`, `#${SECRET.slice(1)}`, '?link=12'])(
    'is asked for a whole one if it is "%s"',
    async (behind) => {
      comeWith(behind || '?');
      expect(await alert()).toMatch(/^Адресът не е цял\./u);
      expect(screen.queryByRole('button', { name: 'Отвори записа' })).toBeNull();
    },
  );

  test('can not try one again that does not work any more', async () => {
    comeWith(`#${SECRET}`);
    answer(404);
    press('Отвори записа');
    expect(await alert()).toMatch(/^Тази връзка не работи\./u);
    expect(screen.queryByRole('button', { name: 'Отвори записа' })).toBeNull();
  });

  test.each([
    [429, /^Твърде много опити/u],
    [500, /^Не се отвори\./u],
  ])('can try again when the server says %i', async (status, words) => {
    comeWith(`#${SECRET}`);
    answer(status);
    press('Отвори записа');
    expect(await alert()).toMatch(words);
    answer(200, { id: LINK });
    answer(200, shared());
    press('Отвори записа');
    await screen.findByRole('heading', { name: 'Жътва край реката' });
  });

  test('is led to the sign-in, and after that opens it', async () => {
    comeWith(`#${SECRET}`);
    answer(401);
    press('Отвори записа');
    const signIn = await screen.findByRole('link', { name: 'Вход' });
    expect(signIn.getAttribute('href')).toBe('/#Login');
    expect(location.hash).toBe(`#${SECRET}`);
  });

  test('is led to their own items if the link is theirs', async () => {
    comeWith(`#${SECRET}`);
    answer(409);
    press('Отвори записа');
    await screen.findByText(/^Тази връзка е от теб\./u);
    const own = screen
      .getAllByRole('link', { name: 'Моите записи' })
      .map((each) => each.getAttribute('href'));
    expect(own).toContain('/moyat-profil/zapisi');
  });
});

describe('what a link leads to', () => {
  test('is a photograph with all that is known about it', async () => {
    await comeBack(
      shared({
        item: {
          ...PHOTO,
          ...{ description: 'Почивка.\n\nПо пладне.', source: 'от албума' },
          mentions: [
            ...[{ id: 'm1', role: 'shown', name: 'баба Донка', bornIn: 1891, diedIn: 1974 }],
          ],
        } as Item,
        places: [VILLAGE],
      }),
    );
    expect(addresses()).toEqual([HERE]);
    await screen.findByText(/^Това още не е на сайта/u);
    await screen.findByRole('button', { name: 'Разгледай: Жътва край реката' });
    const pictures = [...document.querySelectorAll('img')].map((each) => each.getAttribute('src'));
    expect(pictures).toContain(`${HERE}/pages/1/views/medium`);
    screen.getByText('Почивка.');
    screen.getByText('По пладне.');
    screen.getByText(/баба Донка/u);
    screen.getByText(/Белица/u);
    screen.getByText('от албума');
    const report = screen.getByRole('link', { name: 'пиши ни' });
    expect(report.getAttribute('href')).toBe('/pishi-ni');
  });

  test('is a recording, with where those who speak are from', async () => {
    await comeBack(shared({ item: TALK, homes: [VILLAGE] }));
    await screen.findByRole('button', { name: 'Пусни' });
    const sound = document.querySelector('audio');
    expect(sound?.getAttribute('src')).toBe(`${HERE}/parts/1/sound`);
    screen.getByText(/Устройството ти е наред/u);
    screen.getByText(/Донка Примерова/u);
    screen.getByText(/Белица/u);
    expect(screen.queryByText(/^Натисни картинката/u)).toBeNull();
  });

  test('is its page once everybody can see it', async () => {
    await comeBack({ isPublic: true, id: 'c1' });
    const page = await screen.findByRole('link', { name: 'Към страницата му' });
    expect(page.getAttribute('href')).toBe('/arhiv/c1');
  });

  test.each([404, 500])('is nothing when the server says %i, until it answers', async (status) => {
    answer(status);
    comeWith(`?link=${LINK}`);
    expect(await alert()).toMatch(/^Записът не дойде\./u);
    answer(200, shared());
    press('Опитай пак');
    await screen.findByRole('heading', { name: 'Жътва край реката' });
  });

  test('is shown only to whoever is signed in', async () => {
    answer(401);
    comeWith(`?link=${LINK}`);
    await screen.findByText(/^За да видиш записа, влез в профила си\./u);
    await screen.findByRole('link', { name: 'Вход' });
  });

  test('has no accessibility problems, in either language', async () => {
    for (const locale of ['bg', 'en'] as const) {
      for (const item of [PHOTO, TALK]) {
        const { container, unmount } = await comeBack(shared({ item }), locale);
        expect(await accessibilityProblems(container)).toEqual([]);
        unmount();
      }
    }
  });
});
