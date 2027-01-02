// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { teachDialogs } from '@rodnapamet/ui/testing';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../../messages/bg.json' with { type: 'json' };
import { addresses, answer, answers, press, startAfresh } from '../../tests/answers.ts';
import { Pictures } from './Pictures.tsx';
import { Share } from './Share.tsx';

const { reader: words, share } = messages.item;
const ITEM = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80';
const ADDRESS = `/api/v1/archive/items/${ITEM}`;
const PAGES = `${ADDRESS}/pages`;
const TO_CORRECT = `/popravka/tekst#${ITEM}`;
const HERE = `${location.origin}/arhiv/${ITEM}`;

beforeAll(teachDialogs);

beforeEach(() => {
  history.replaceState(null, '', `/arhiv/${ITEM}`);
  startAfresh();
  vi.useRealTimers();
});

const photos = (count = 3, Shown = Pictures) => {
  const pictures = Array.from({ length: count }, (_, place) => ({
    ...{ first: place + 1, pages: 1 },
    ...{ width: 1500, height: 1000 },
  }));
  render(
    <Shown
      {...{ address: ADDRESS, title: 'Сватбата', isBook: false, language: undefined }}
      {...{ pictures, toCorrect: TO_CORRECT, words, share }}
    />,
  );
};

/** A book in two files, of forty pages together. */
const book = () => {
  render(
    <Pictures
      {...{ address: ADDRESS, title: 'Песни', isBook: true, language: 'bg', words, share }}
      toCorrect={TO_CORRECT}
      pictures={[
        { first: 1, pages: 30, width: 800, height: 1200 },
        { first: 31, pages: 10, width: 1200, height: 800 },
      ]}
    />,
  );
};

const reader = () => within(screen.getByRole('dialog'));
const isOpen = () => screen.queryByRole('dialog') !== null;
const shown = () =>
  reader()
    .getAllByRole('img')
    .map((picture) => picture.getAttribute('alt'));
const opened = () =>
  waitFor(() => {
    expect(isOpen()).toBe(true);
  });
const open = (name = 'Разгледайте: Снимка 1 от 3') => {
  press(name);
  return opened();
};
const goBack = () => {
  history.back();
  return waitFor(() => {
    expect(isOpen()).toBe(false);
  });
};

describe('the pictures of an item', () => {
  it('stand on the page, and only the first is asked for at once', () => {
    photos();
    const pictures = [...document.querySelectorAll('img')].slice(0, 3);
    expect(pictures.map((each) => each.getAttribute('src'))).toEqual(
      [1, 2, 3].map((page) => `${PAGES}/${String(page)}/views/medium`),
    );
    expect(pictures.map((each) => each.getAttribute('loading'))).toEqual(['eager', 'lazy', 'lazy']);
    expect(pictures[0]?.getAttribute('srcset')).toBe(
      `${PAGES}/1/views/small 480w, ${PAGES}/1/views/medium 1200w, ${PAGES}/1/views/large 1500w`,
    );
  });

  it('are called by the title when there is only one', async () => {
    photos(1);
    await open('Разгледайте: Сватбата');
    expect(shown()).toEqual(['Сватбата']);
  });

  it('open one by one, and each has an address', async () => {
    photos();
    await open('Разгледайте: Снимка 2 от 3');
    expect(location.hash).toBe('#p2');
    expect(shown()).toEqual(['Снимка 2 от 3']);
    press('Следваща');
    expect(shown()).toEqual(['Снимка 3 от 3']);
    await waitFor(() => {
      expect(location.hash).toBe('#p3');
    });
    await goBack();
    expect(location.hash).toBe('');
  });

  it('close with the button, and nothing of them stays in the address', async () => {
    photos();
    await open();
    press('Затворете');
    await waitFor(() => {
      expect(location.href).toBe(HERE);
    });
    expect(isOpen()).toBe(false);
  });

  it('open by themselves for whoever has a link to one, who stays here when it closes', async () => {
    history.replaceState(null, '', '#p3');
    photos();
    await opened();
    expect(shown()).toEqual(['Снимка 3 от 3']);
    const before = history.length;
    press('Затворете');
    expect(isOpen()).toBe(false);
    expect(location.href).toBe(HERE);
    expect(history.length).toBe(before);
  });

  it.each(['#p0', '#p4', '#p', '#p1x', '#content'])('stay closed for %s', (behind) => {
    history.replaceState(null, '', behind);
    photos();
    expect(isOpen()).toBe(false);
  });

  it('change the address once for many pages that were turned quickly', async () => {
    history.replaceState(null, '', '#p1');
    photos(9);
    await opened();
    vi.useFakeTimers();
    const written = vi.spyOn(history, 'replaceState');
    for (let time = 0; time < 5; time += 1) press('Следваща');
    expect(location.hash).toBe('#p1');
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(location.hash).toBe('#p6');
    expect(written).toHaveBeenCalledOnce();
  });

  it('leave the address alone after somebody has gone back', async () => {
    history.replaceState(null, '', '#p1');
    photos();
    await opened();
    vi.useFakeTimers();
    press('Следваща');
    act(() => {
      history.replaceState(null, '', '#content');
      vi.advanceTimersByTime(300);
    });
    expect(location.hash).toBe('#content');
  });

  it('leave the address of another item alone, once somebody has gone there', async () => {
    history.replaceState(null, '', '#p1');
    photos();
    await opened();
    vi.useFakeTimers();
    press('Следваща');
    cleanup();
    history.replaceState(null, '', '#p3');
    vi.advanceTimersByTime(300);
    expect(location.hash).toBe('#p3');
  });
});

describe('a reader that is slow to come', () => {
  afterEach(() => {
    vi.doUnmock('./Reading.tsx');
    vi.resetModules();
  });

  /** The pictures of a page that has not loaded the reader yet, and what ends the waiting for it. */
  const waiting = async () => {
    vi.resetModules();
    const { promise, resolve, reject } = Promise.withResolvers<object>();
    vi.doMock('./Reading.tsx', () => promise);
    const { Pictures: Fresh } = await import('./Pictures.tsx');
    photos(3, Fresh);
    press('Разгледайте: Снимка 2 от 3');
    return {
      arrive: async () => {
        resolve(await vi.importActual<object>('./Reading.tsx'));
        await opened();
      },
      fail: () => {
        reject(new Error('offline'));
      },
    };
  };

  it('is announced, and opens at the picture', async () => {
    const { arrive } = await waiting();
    expect(screen.queryByText(words.opening)).toBeNull();
    expect(await screen.findByText(words.opening)).toBeTruthy();
    await arrive();
    expect(shown()).toEqual(['Снимка 2 от 3']);
    expect(screen.queryByText(words.opening)).toBeNull();
  });

  it('says so when it does not come at all, and the page is as before', async () => {
    const { fail } = await waiting();
    await waitFor(() => {
      expect(location.hash).toBe('#p2');
    });
    fail();
    expect(await screen.findByText(words.failedToOpen)).toBeTruthy();
    await waitFor(() => {
      expect(location.href).toBe(HERE);
    });
    expect(isOpen()).toBe(false);
  });
});

describe('a book', () => {
  it('shows only its cover, and then every page in its own shape', async () => {
    book();
    expect(screen.getAllByRole('button', { name: /^Разгледайте/u })).toHaveLength(1);
    await open('Разгледайте: Песни');
    expect(shown()).toEqual(['Страница 1 от 40']);
    fireEvent.change(reader().getByLabelText('Страница номер'), { target: { value: '31' } });
    fireEvent.blur(reader().getByLabelText('Страница номер'));
    expect(shown()).toEqual(['Страница 31 от 40']);
    expect(reader().getByRole('img').getAttribute('sizes')).toBe('min(100vw, 150.0vh)');
  });

  const read = async () => {
    book();
    await open('Разгледайте: Песни');
    press('Текст');
  };

  it('can be read as text, in its own language and with a warning', async () => {
    answer(200, { text: 'Хубава си, моя горо.\n\nМиришеш на младост.', isAwaited: false });
    await read();
    expect(reader().getByText('Текстът идва…')).toBeTruthy();
    const line = await reader().findByText('Миришеш на младост.');
    expect(line.parentElement?.lang).toBe('bg');
    expect(line.parentElement?.children).toHaveLength(2);
    expect(reader().getByText(/^Прочетено е от програма/u)).toBeTruthy();
    expect(addresses()).toEqual([`${PAGES}/1/text`]);
  });

  it('says so when somebody has compared it with the page', async () => {
    answer(200, {
      text: 'Хубава си, моя горо.',
      isAwaited: false,
      isChecked: true,
      isByProgram: false,
    });
    await read();
    expect(await reader().findByText(words.checkedBy)).toBeTruthy();
    expect(reader().queryByText(words.readBy)).toBeNull();
  });

  it.each(['Хубава си', ''])('leads to where the text %j is corrected', async (text) => {
    answer(200, { text, isAwaited: false });
    await read();
    const link = await reader().findByRole('link', { name: 'Поправете текста' });
    expect(link.getAttribute('href')).toBe(`/popravka/tekst#${ITEM}/1`);
  });

  it.each([
    [{ text: null, isAwaited: true }, words.awaited],
    [{ text: null, isAwaited: false }, words.unread],
    [{ text: '', isAwaited: false }, words.empty],
  ])('says why there is no text: %j', async (body, said) => {
    answer(200, body);
    await read();
    expect(await reader().findByText(said)).toBeTruthy();
    expect(reader().queryByText(words.readBy)).toBeNull();
  });

  it('asks again when the text did not come', async () => {
    answer(500);
    await read();
    await reader().findByText(words.failed);
    answer(200, { text: 'Дойде', isAwaited: false });
    press(words.again);
    expect(await reader().findByText('Дойде')).toBeTruthy();
  });

  it('forgets a text that comes after the page was turned', async () => {
    let bring: (answer: Response) => void = () => undefined;
    answers.mockReturnValueOnce(
      new Promise((resolve) => {
        bring = resolve;
      }),
    );
    await read();
    answer(200, { text: 'Втора страница', isAwaited: false });
    press('Следваща');
    await reader().findByText('Втора страница');
    await act(async () => {
      bring(Response.json({ text: 'Първа страница', isAwaited: false }));
      await Promise.resolve();
    });
    expect(reader().queryByText('Първа страница')).toBeNull();
  });
});

describe('sharing', () => {
  const device = (has: object) => {
    vi.stubGlobal('navigator', has);
  };
  const copied = vi.fn<(address: string) => Promise<void>>();
  const clipboard = { writeText: copied };
  const pressShare = () => {
    render(<Share title="Сватбата" words={share} />);
    press(share.action);
  };

  beforeEach(() => {
    vi.unstubAllGlobals();
    copied.mockReset().mockResolvedValue();
  });

  it('hands the address of the page to the device', async () => {
    const hand = vi.fn<(what: object) => Promise<void>>().mockResolvedValue();
    device({ share: hand, clipboard });
    history.replaceState(null, '', '#p2');
    pressShare();
    await waitFor(() => {
      expect(hand).toHaveBeenCalledExactlyOnceWith({ title: 'Сватбата', url: HERE });
    });
    expect(copied).not.toHaveBeenCalled();
  });

  it('hands over the address of the very picture that is open', async () => {
    device({ clipboard });
    photos();
    await open('Разгледайте: Снимка 2 от 3');
    press(share.action, reader());
    expect(await reader().findByText(share.copied)).toBeTruthy();
    expect(copied).toHaveBeenCalledExactlyOnceWith(`${HERE}#p2`);
  });

  it('says nothing when somebody changes their mind', async () => {
    const hand = vi.fn(() => Promise.reject(new DOMException('No', 'AbortError')));
    device({ share: hand, clipboard });
    pressShare();
    await waitFor(() => {
      expect(hand).toHaveBeenCalled();
    });
    await act(() => Promise.resolve());
    expect(copied).not.toHaveBeenCalled();
    expect(screen.queryByText(share.copied)).toBeNull();
  });

  it('copies the address when the device refuses to hand it over', async () => {
    device({ share: () => Promise.reject(new DOMException('No', 'NotAllowedError')), clipboard });
    pressShare();
    expect(await screen.findByText(share.copied)).toBeTruthy();
  });

  it('shows the address when it can not even be copied', async () => {
    device({});
    pressShare();
    expect(await screen.findByText(`Адресът е ${HERE}`)).toBeTruthy();
  });
});
