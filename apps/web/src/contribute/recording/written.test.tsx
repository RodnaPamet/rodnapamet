// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alert, answer, answers, fill, press, startAfresh } from '../../../tests/answers.ts';
import {
  moveTo,
  named,
  openRecording,
  playsAt,
  RECORDED,
  SECOND_FILE,
  TALK,
} from '../../../tests/recordings.tsx';
import { FILE, ID } from '../../../tests/telling.tsx';

const HEADING = 'Какво се казва в записа?';
const END = 'Готово ли е?';
const FIRST = 'Текст на записа: Част 1';
const SECOND = 'Текст на записа: Част 2';
const FILE_FIELD = 'Имаш текста във файл?';

const address = (file: string) => `/api/v1/archive/items/${ID}/files/${file}/transcript`;
const field = (label = FIRST) => screen.getByLabelText<HTMLTextAreaElement>(label);
/** The texts that were sent to be kept, with the file to which each belongs. */
const sent = () =>
  answers.mock.calls.flatMap(([to, init]) => {
    const file = [FILE, SECOND_FILE].find((one) => to === address(one));
    const isKept = file !== undefined && init?.method === 'PUT';
    return isKept ? [[file, (JSON.parse(init.body as string) as { text: string }).text]] : [];
  });
/** Whether the browser asks before the page goes. */
const isAsked = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
const rest = () => act(() => vi.advanceTimersByTimeAsync(5_000));

async function openIt(item: object = named(TALK)) {
  await openRecording(item, END);
  press(`Промени: ${HEADING}`);
  await screen.findByRole('heading', { name: HEADING });
}
const withTexts = (...written: string[]) => named({ ...TALK, written });
const aOnePart = () => ({ ...named(TALK), files: RECORDED.files.slice(0, 1) });

beforeEach(() => {
  startAfresh();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('what is said in a recording', () => {
  it('needs nobody to write it', async () => {
    await openIt();
    expect(field().value).toBe('');
    press('Напред');
    expect(await screen.findByRole('heading', { name: END })).toBeTruthy();
    expect(sent()).toEqual([]);
    expect(screen.getByText('Файлове с текст: 0 от 2')).toBeTruthy();
  });

  it('is kept by itself while somebody writes', async () => {
    await openIt();
    fill(FIRST, '0:01 Добър');
    expect(isAsked()).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    fill(FIRST, '0:01 Добър ден.');
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(sent()).toEqual([]);
    answer(200, {});
    await rest();
    expect(sent()).toEqual([[FILE, '0:01 Добър ден.']]);
    expect(screen.getByText('Текстът е запазен.')).toBeTruthy();
    expect(isAsked()).toBe(false);
    fill(SECOND, '0:02 Да.');
    expect(screen.queryByText('Текстът е запазен.')).toBeNull();
    answer(200, {});
    press('Напред');
    expect(await screen.findByRole('heading', { name: END })).toBeTruthy();
    expect(sent()).toEqual([
      [FILE, '0:01 Добър ден.'],
      [SECOND_FILE, '0:02 Да.'],
    ]);
    expect(screen.getByText('Файлове с текст: 2 от 2')).toBeTruthy();
    await rest();
    expect(sent()).toHaveLength(2);
    press(`Промени: ${HEADING}`);
    expect(field().value).toBe('0:01 Добър ден.');
  });

  it('stays there when it could not be kept, and is sent again', async () => {
    await openIt(aOnePart());
    fill('Текст на записа', '0:01 Да.');
    answers.mockRejectedValueOnce(new TypeError('offline'));
    await rest();
    expect(screen.getByText(/^Не успяхме да запазим последното/u)).toBeTruthy();
    expect(isAsked()).toBe(true);
    answer(200, {});
    fill('Текст на записа', '0:01 Да, да.');
    await rest();
    expect(screen.getByText('Текстът е запазен.')).toBeTruthy();
    expect(sent().map(([, text]) => text)).toEqual(['0:01 Да.', '0:01 Да, да.']);
  });

  it('never comes to us in the wrong order', async () => {
    await openIt(aOnePart());
    let arrive: (answer: Response) => void = () => undefined;
    answers.mockReturnValueOnce(
      new Promise((resolve) => {
        arrive = resolve;
      }),
    );
    fill('Текст на записа', 'Първо.');
    await rest();
    fill('Текст на записа', 'Второ.');
    await rest();
    expect(sent().map(([, text]) => text)).toEqual(['Първо.']);
    answer(200, {});
    await act(async () => {
      arrive(Response.json({}));
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(sent().map(([, text]) => text)).toEqual(['Първо.', 'Второ.']);
    expect(isAsked()).toBe(false);
  });

  it('comes back from us, and from the question before', async () => {
    await openRecording(withTexts(SECOND_FILE), END);
    expect(screen.getByText('Файлове с текст: 1 от 2')).toBeTruthy();
    answer(200, { text: '0:05 Седенка.' });
    press(`Промени: ${HEADING}`);
    await vi.waitFor(() => {
      expect(field(SECOND).value).toBe('0:05 Седенка.');
    });
    expect(answers.mock.calls.at(-1)?.[0]).toBe(address(SECOND_FILE));
    fill(SECOND, '');
    answer(200, {});
    press('Назад');
    expect(screen.queryByRole('heading', { name: HEADING })).toBeNull();
    await vi.waitFor(() => {
      expect(sent()).toEqual([[SECOND_FILE, '']]);
    });
  });

  it('can be asked for again when it does not load', async () => {
    await openRecording(withTexts(FILE), END);
    answer(500);
    press(`Промени: ${HEADING}`);
    expect(await alert()).toBe('Текстът не се зареди.');
    expect(screen.queryByLabelText(FIRST)).toBeNull();
    answer(200, { text: null });
    press('Опитай пак');
    expect((await screen.findByLabelText<HTMLTextAreaElement>(FIRST)).value).toBe('');
  });
});

describe('a mistake in the times', () => {
  it('is told beside the text, and what is right is kept', async () => {
    await openIt();
    fill(FIRST, '0:09 Да.\n0:01 Не.');
    fill(SECOND, '0:02 Да.');
    answer(200, {});
    await rest();
    expect(sent()).toEqual([[SECOND_FILE, '0:02 Да.']]);
    const mistake = 'Времето в реда „0:01 Не.“ е по-рано от времето преди него.';
    expect(screen.getByText(mistake)).toBeTruthy();
    expect(screen.queryByText('Текстът е запазен.')).toBeNull();
    press('Напред');
    expect(screen.getByRole('heading', { name: HEADING })).toBeTruthy();
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(field());
    });
    answer(200, {});
    fill(FIRST, '0:01 Не.');
    press('Напред');
    expect(await screen.findByRole('heading', { name: END })).toBeTruthy();
  });

  it('may be one that only we can find', async () => {
    await openIt();
    const refused = { error: { code: 'bad_request', fields: ['body.text'] } };
    fill(FIRST, 'Число.');
    answer(400, refused);
    await rest();
    expect(screen.getByText(/Провери дали в него няма ЕГН/u)).toBeTruthy();
    answer(400, refused);
    press('Напред');
    await vi.waitFor(() => {
      expect(sent()).toHaveLength(2);
    });
    expect(screen.getByText(/Провери дали в него няма ЕГН/u)).toBeTruthy();
    expect(screen.getByRole('heading', { name: HEADING })).toBeTruthy();
    answer(429);
    press('Напред');
    expect(await alert()).toBeTruthy();
  });
});

describe('beside the player', () => {
  it('the time is written by a button, and the last words can be heard again', async () => {
    await openIt();
    playsAt(155.7);
    fill(FIRST, '0:01 Да.');
    press('Сложи времето 2:35');
    expect(field().value).toBe('0:01 Да.\n2:35 ');
    expect(document.activeElement).toBe(field());
    answer(200, {});
    await rest();
    expect(sent()).toEqual([[FILE, '0:01 Да.\n2:35 ']]);
    press('Чуй пак последните 5 секунди');
    expect(screen.getByLabelText<HTMLInputElement>('Място в записа').value).toBe('150');
    moveTo(2);
    press('Чуй пак последните 5 секунди');
    expect(screen.getByLabelText<HTMLInputElement>('Място в записа').value).toBe('0');
    field().setSelectionRange(0, 0);
    press('Сложи времето 0:00');
    expect(field().value).toBe('0:00 0:01 Да.\n2:35 ');
  });

  it('a text that we had goes on at its end', async () => {
    await openRecording(withTexts(FILE), END);
    answer(200, { text: '0:05 Седенка.' });
    press(`Промени: ${HEADING}`);
    await screen.findByLabelText(FIRST);
    playsAt(7);
    field().setSelectionRange(0, 0);
    press('Сложи времето 0:07');
    expect(field().value).toBe('0:05 Седенка.\n0:07 ');
  });

  it('says what becomes of the muted moments, and waits for the check', async () => {
    const item = named(TALK);
    const files = item.files.map((file, place) => ({
      ...{ ...file, state: place === 0 ? 'arrived' : 'refused', views: ['original'] },
      muted: [{ from: 1, to: 2 }],
    }));
    await openIt({ ...item, files });
    expect(screen.getByText('Ще можеш да пишеш, щом проверим записа.')).toBeTruthy();
    expect(screen.getByText(/на сайта ще пише \[…\]/u)).toBeTruthy();
    expect(screen.queryByLabelText(FILE_FIELD)).toBeNull();
  });
});

describe('a file with the text', () => {
  const bring = async (text: string) => {
    const user = userEvent.setup({ advanceTimers: (wait) => vi.advanceTimersByTime(wait) });
    await user.upload(screen.getByLabelText(new RegExp(`^${FILE_FIELD}`, 'u')), [
      new File([text], 'text.srt', { type: 'text/plain' }),
    ]);
  };

  it('fills the field', async () => {
    await openIt(aOnePart());
    await bring('1\n00:00:01,000 --> 00:00:02,000\nДобър ден.\n');
    expect(await screen.findByText(/^Текстът от файла вече е в полето/u)).toBeTruthy();
    expect(field('Текст на записа').value).toBe('0:01 Добър ден.');
    expect(screen.queryByLabelText(new RegExp(FILE_FIELD, 'u'))).toBeNull();
    answer(200, {});
    await rest();
    expect(sent()).toEqual([[FILE, '0:01 Добър ден.']]);
  });

  it('may hold nothing', async () => {
    await openIt(aOnePart());
    await bring('1\n00:00:01,000 --> 00:00:02,000\n');
    expect(await screen.findByText('В този файл не намерихме текст.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(new RegExp(FILE_FIELD, 'u')), { target: { files: [] } });
    expect(field('Текст на записа').value).toBe('');
    await rest();
    expect(sent()).toEqual([]);
  });
});
