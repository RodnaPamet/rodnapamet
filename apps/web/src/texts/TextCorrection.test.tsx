// @vitest-environment jsdom
import type { OpenedText, TextVersions } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  press,
  startAfresh,
  unfold,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { MESSAGES } from '../i18n/messages.ts';
import type { Locale } from '../i18n/routing.ts';
import { TextCorrection } from './TextCorrection.tsx';

const ITEM = '0197f1f0-0000-7000-8000-000000000007';
const MEMBER = '0197f1f0-0000-7000-8000-000000000008';
const PAGE: OpenedText = {
  item: { id: ITEM, title: 'Песни от нашия край', language: 'bg', pages: 120 },
  number: 12,
  size: { width: 1700, height: 2400 },
  sound: null,
  version: 1,
  text: 'ПѢСНИ\nогъ нашия край',
  isChecked: false,
  takesEffect: false,
  canDecide: false,
  own: null,
};
const BETTER = 'ПѢСНИ\nотъ нашия край';
const SENT = { state: 'waiting', sentAt: '2026-12-02T10:00:00.000Z', reason: null } as const;
const DECIDES = { ...PAGE, canDecide: true, takesEffect: true };

type Version = TextVersions['versions'][number];
const READ: Version = {
  ...{ number: 1, madeAt: null, isChecked: false, restored: null, changes: [], member: null },
};
const MENDED: Version = {
  ...{ number: 2, madeAt: '2026-12-03T10:00:00.000Z', isChecked: true, restored: null },
  changes: [{ at: 1, before: ['огъ нашия край'], after: ['отъ нашия край'] }],
  member: MEMBER,
};
const versions = (list: Version[], next: number | null = null): TextVersions => ({
  versions: list,
  next,
});

const correction = (language: Locale = 'bg') => {
  const { text, corrections } = MESSAGES[language];
  const { versions: ofVersions, ...texts } = text;
  return (
    <TextCorrection
      paths={{
        open: '/api/v1/items/{id}/pages/{number}/correction',
        correct: '/api/v1/items/{id}/pages/{number}/corrections',
        versions: '/api/v1/items/{id}/pages/{number}/versions',
        restore: '/api/v1/items/{id}/pages/{number}/restorations',
        picture: '/api/v1/items/{id}/pages/{number}/views/{name}',
      }}
      pages={{ home: '/', places: '/mesta', decide: '/popravki', item: '/arhiv', team: '/ekip' }}
      texts={{
        ...texts,
        versions: { ...ofVersions, restore: { ...corrections.answers, ...ofVersions.restore } },
      }}
      missing={{
        loading: 'Отваряме…',
        notLoaded: 'Не се зареди.',
        again: 'Опитай пак',
        notYou: 'Не си тук.',
        signIn: 'Вход',
      }}
      language={language}
    />
  );
};

const TEXT = 'Текстът на страницата';
const written = () => screen.getByLabelText<HTMLTextAreaElement>(TEXT);

/** Opens the page for somebody who wants to correct it. */
const open = async (page = PAGE) => {
  location.hash = `${ITEM}/${String(page.number)}`;
  answer(200, page);
  const shown = show(correction());
  await screen.findByRole('form');
  return shown;
};
/** Opens it for somebody who decides, with all that has stood there before. */
const openWithVersions = async (past: TextVersions, page: OpenedText = DECIDES) => {
  location.hash = `${ITEM}/${String(page.number)}`;
  answer(200, page);
  answer(200, past);
  const shown = show(correction());
  await screen.findByText(/^Версия \d+, сега при страницата$/u);
  return shown;
};
const past = () => within(screen.getByRole('list')).getAllByRole('listitem');

/** Whether the browser would ask before it closes the page. */
const isKept = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
/** Presses a link, and says whether the browser would follow it. Here it does not. */
const follow = (name: string) => {
  let isFollowed = false;
  const stay = (event: Event) => {
    isFollowed = !event.defaultPrevented;
    event.preventDefault();
  };
  window.addEventListener('click', stay, { once: true });
  fireEvent.click(screen.getByRole('link', { name }));
  return isFollowed;
};

beforeEach(startAfresh);

describe('which page it is', () => {
  test('without one, people learn how to come here from a book', () => {
    show(correction());
    expect(screen.getByText(/^Първо отвори страница на книга/u)).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/mesta');
    expect(answers).not.toHaveBeenCalled();
  });

  test.each(['tekst', ITEM, `${ITEM}/0`, `${ITEM}/12/3`, `${ITEM}/12345678`, `x${ITEM}/1`])(
    '"%s" is none',
    (behind) => {
      location.hash = behind;
      show(correction());
      expect(screen.getByText(/^Първо отвори страница на книга/u)).toBeTruthy();
      expect(answers).not.toHaveBeenCalled();
    },
  );

  test('the page that everybody gets says nothing about it', () => {
    expect(renderToStaticMarkup(correction())).toBe('');
  });

  test('whoever is not signed in learns that', async () => {
    location.hash = `${ITEM}/12`;
    answer(401);
    show(correction());
    expect(await screen.findByText('Не си тук.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Вход' }).getAttribute('href')).toBe('/#Login');
  });

  test('a page that nobody finds can be asked for again', async () => {
    location.hash = `${ITEM}/12`;
    answer(404);
    show(correction());
    await screen.findByText('Не се зареди.');
    answer(200, PAGE);
    press('Опитай пак');
    await screen.findByRole('form');
    expect(addresses()).toEqual([
      `/api/v1/items/${ITEM}/pages/12/correction`,
      `/api/v1/items/${ITEM}/pages/12/correction`,
    ]);
  });

  test('from it one comes back to the book, and to the pages beside it', async () => {
    await open();
    const ways = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(ways).toEqual([`/arhiv/${ITEM}#p12`, `#${ITEM}/11`, `#${ITEM}/13`]);
  });

  test.each([
    [1, 'Предишна страница', 'Следваща страница'],
    [120, 'Следваща страница', 'Предишна страница'],
  ])('page %i has only one beside it', async (number, absent, present) => {
    await open({ ...PAGE, number });
    expect(screen.queryByRole('link', { name: absent })).toBeNull();
    expect(screen.getByRole('link', { name: present })).toBeTruthy();
  });

  test('the next page is opened on the same page of the site', async () => {
    await open();
    answer(200, { ...PAGE, number: 13, text: 'Събрани отъ единъ учитель' });
    act(() => {
      location.hash = `${ITEM}/13`;
      window.dispatchEvent(new Event('hashchange'));
    });
    await expect.poll(() => written().value).toBe('Събрани отъ единъ учитель');
    expect(addresses().at(-1)).toBe(`/api/v1/items/${ITEM}/pages/13/correction`);
  });
});

describe('the picture', () => {
  test('stands there in the copies that exist, and can be moved with the keyboard', async () => {
    await open();
    const picture = screen.getByRole('img', { name: 'Песни от нашия край, страница 12' });
    const copy = (name: string) => `/api/v1/items/${ITEM}/pages/12/views/${name}`;
    expect(picture.getAttribute('src')).toBe(copy('medium'));
    expect(picture.getAttribute('srcset')).toMatch(
      new RegExp(`^${copy('small')} \\d+w, ${copy('medium')} \\d+w`, 'u'),
    );
    const window = screen.getByRole('region', { name: 'Картината на страницата' });
    expect(window.tabIndex).toBe(0);
  });

  test('can be seen from closer', async () => {
    await open();
    const isClose = () => screen.getByRole('img').hasAttribute('data-close');
    const button = screen.getByRole('button', { name: 'Отблизо' });
    expect([isClose(), button.getAttribute('aria-pressed')]).toEqual([false, 'false']);
    press('Отблизо');
    expect([isClose(), button.getAttribute('aria-pressed')]).toEqual([true, 'true']);
    press('Отблизо');
    expect(isClose()).toBe(false);
  });
});

test('the text of a recording has no picture', async () => {
  await open({
    ...PAGE,
    size: { width: 1, height: 1 },
    sound: { part: 1, seconds: 245, from: 0, to: 245 },
  });
  expect(screen.queryByRole('img')).toBeNull();
  expect(written().value).toBe(PAGE.text);
});

describe('a correction', () => {
  test('goes out with the version that it is about', async () => {
    await open();
    expect(written().value).toBe(PAGE.text);
    expect(written().lang).toBe('bg');
    fill(TEXT, BETTER);
    answer(200, { state: 'waiting' });
    answer(200, { ...PAGE, own: { ...SENT, text: BETTER } });
    press('Изпрати');
    expect(await screen.findByText(/^Благодарим! Поправката чака да я прочетем/u)).toBeTruthy();
    const [, sent] = answers.mock.calls;
    expect(sent?.[0]).toBe(`/api/v1/items/${ITEM}/pages/12/corrections`);
    expect(JSON.parse(sent?.[1]?.body as string)).toEqual({
      ...{ version: 1, text: BETTER, isWhole: false },
    });
    // What was just said is enough. The form goes on with what was sent.
    await expect.poll(() => answers.mock.calls.length).toBe(3);
    await expect.poll(() => written().value).toBe(BETTER);
    expect(screen.queryByText(/чака отговор/u)).toBeNull();
  });

  test('may say that all of the page is right now', async () => {
    await open({ ...PAGE, takesEffect: true });
    expect(screen.getByText('Каквото поправиш, излиза веднага.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/^Да, всеки ред/u));
    answer(200, { state: 'accepted' });
    answer(200, { ...PAGE, version: 2, takesEffect: true, isChecked: true });
    press('Изпрати');
    expect(await screen.findByText('Благодарим! Текстът вече е поправен.')).toBeTruthy();
    expect(JSON.parse(answers.mock.calls[1]?.[1]?.body as string)).toMatchObject({
      ...{ text: PAGE.text, isWhole: true },
    });
    // Nobody is asked again whether all of it was compared.
    expect(
      await screen.findByText('Човек вече е сравнил цялата страница с картината.'),
    ).toBeTruthy();
    expect(screen.queryByLabelText(/^Да, всеки ред/u)).toBeNull();
  });

  test('that changes nothing is pointed out at the text', async () => {
    await open();
    answer(400, { error: { code: 'bad_request', fields: ['body.text'] } });
    press('Изпрати');
    await expect.poll(() => written().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/^Смени поне една дума/u)).toBeTruthy();
    expect(document.activeElement).toBe(written());
  });

  test.each([
    [409, /^Докато пишеше, някой промени същите редове/u],
    [429, /^Още не сме прегледали другите ти поправки/u],
    [404, 'Тази страница вече я няма в архива.'],
    [500, 'Не успяхме да изпратим поправката. Опитай пак.'],
  ])('answered with %i is not lost', async (status, said) => {
    await open();
    fill(TEXT, BETTER);
    answer(status);
    press('Изпрати');
    expect(await alert()).toMatch(said);
    expect(written().value).toBe(BETTER);
    expect(isKept()).toBe(true);
  });

  test('of somebody who is not signed in any more asks for that', async () => {
    await open();
    fill(TEXT, BETTER);
    answer(401);
    press('Изпрати');
    expect(await screen.findByText('Не си тук.')).toBeTruthy();
  });
});

describe('the last correction of whoever looks', () => {
  test.each([
    [{ ...SENT, text: BETTER }, /^Поправката ти от 2 декември 2026 г\. чака отговор\. Тук е/u],
    [{ ...SENT, text: null }, /чака отговор, но междувременно някой е сменил същите редове/u],
    [
      { ...SENT, state: 'accepted', text: null } as const,
      'Поправката ти от 2 декември 2026 г. е приета.',
    ],
    [
      { ...SENT, state: 'declined', reason: 'Така пише в книгата.', text: null } as const,
      'Поправката ти от 2 декември 2026 г. е отказана. Отговорът ни: Така пише в книгата.',
    ],
  ])('is told about: %o', async (own, said) => {
    await open({ ...PAGE, own });
    expect(screen.getByRole('status').textContent).toMatch(said);
    expect(written().value).toBe(own.text ?? PAGE.text);
  });
});

describe('what is not sent yet', () => {
  test('is kept when somebody closes the page by mistake', async () => {
    await open();
    expect(isKept()).toBe(false);
    fill(TEXT, BETTER);
    expect(isKept()).toBe(true);
  });

  test('is asked about before the next page opens', async () => {
    const question = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    await open();
    expect(follow('Следваща страница')).toBe(true);
    expect(question).not.toHaveBeenCalled();
    fill(TEXT, BETTER);
    expect(follow('Следваща страница')).toBe(false);
    expect(follow('Предишна страница')).toBe(true);
    expect(question).toHaveBeenLastCalledWith(MESSAGES.bg.text.leave);
  });

  test('is nothing any more once it was sent', async () => {
    await open();
    fill(TEXT, BETTER);
    answer(200, { state: 'waiting' });
    answer(200, { ...PAGE, own: { ...SENT, text: BETTER } });
    press('Изпрати');
    await screen.findByText(/^Благодарим!/u);
    expect(isKept()).toBe(false);
  });

  test('is forgotten with the page', async () => {
    const { unmount } = await open();
    fill(TEXT, BETTER);
    unmount();
    expect(isKept()).toBe(false);
  });
});

describe('for whoever decides', () => {
  test('there is a way to all that wait, and the past of the page', async () => {
    await openWithVersions(versions([MENDED, READ]), { ...DECIDES, version: 2 });
    const way = screen.getByRole('link', { name: 'Всички поправки, които чакат' });
    expect(way.getAttribute('href')).toBe('/popravki');
    expect(addresses().at(-1)).toBe(`/api/v1/items/${ITEM}/pages/12/versions?`);
    const [mended, read] = past();
    expect(mended?.textContent).toMatch(/^Версия 2, сега при страницатаОт 3 декември 2026 г\./u);
    expect(mended?.textContent).toContain('Човек е сравнил цялата страница с картината.');
    expect(mended?.querySelector('del')?.textContent).toBe('огъ нашия край');
    const member = within(mended ?? expect.fail()).getByRole('link');
    expect(member.getAttribute('href')).toBe(`/ekip#${MEMBER}`);
    expect(read?.textContent).toMatch(/^Версия 1Така го е прочела програмата\./u);
    // What stands there now has no way back to itself.
    expect(mended?.querySelector('form')).toBeNull();
    expect(read?.querySelector('form')).not.toBeNull();
  });

  test('others see neither', async () => {
    await open();
    expect(screen.queryByRole('link', { name: /които чакат/u })).toBeNull();
    expect(screen.queryByText('Как се е променял текстът')).toBeNull();
    expect(answers).toHaveBeenCalledTimes(1);
  });

  test('an older text can stand there again', async () => {
    await openWithVersions(versions([MENDED, READ]), { ...DECIDES, version: 2 });
    unfold('Върни версия 1');
    answer(200, {});
    answer(200, { ...DECIDES, version: 3 });
    answer(
      200,
      versions([
        { ...READ, number: 3, madeAt: '2026-12-04T10:00:00.000Z', restored: 1 },
        ...[MENDED, READ],
      ]),
    );
    press('Върни я');
    expect(await screen.findByText('Текстът отново е като във версия 1.')).toBeTruthy();
    const [, , restoring] = answers.mock.calls;
    expect(restoring?.[0]).toBe(`/api/v1/items/${ITEM}/pages/12/restorations`);
    expect(JSON.parse(restoring?.[1]?.body as string)).toEqual({ number: 1, version: 2 });
    await screen.findByText('Версия 3, сега при страницата');
    expect(past()[0]?.textContent).toContain('Върната е версия 1.');
  });

  test('the past goes on further back', async () => {
    await openWithVersions(versions([MENDED], 2), { ...DECIDES, version: 2 });
    answer(200, versions([READ]));
    press('Покажи по-старите');
    await expect.poll(() => past().length).toBe(2);
    expect(asked()).toEqual([`GET /api/v1/items/${ITEM}/pages/12/versions?&before=2`]);
  });

  test('a past that does not come leaves the form where it is', async () => {
    location.hash = `${ITEM}/12`;
    answer(200, DECIDES);
    answer(500);
    show(correction());
    expect(await screen.findByText('Не успяхме да заредим версиите.')).toBeTruthy();
    expect(written().value).toBe(PAGE.text);
  });
});

test('everybody can use it', async () => {
  const { container } = await openWithVersions(versions([MENDED, READ]), {
    ...DECIDES,
    version: 2,
    own: { ...SENT, text: BETTER },
  });
  expect(await accessibilityProblems(container)).toEqual([]);
});

test('it speaks English too', async () => {
  location.hash = `${ITEM}/12`;
  answer(200, PAGE);
  show(correction('en'), 'en');
  expect(await screen.findByRole('link', { name: 'Песни от нашия край, page 12' })).toBeTruthy();
});
