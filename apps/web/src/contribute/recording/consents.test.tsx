// @vitest-environment jsdom
import { textToAsk } from '@rodnapamet/core/consent/texts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { alert, answer, answers, press, startAfresh } from '../../../tests/answers.ts';
import {
  ANA,
  ana,
  donka,
  moveTo,
  named,
  openRecording,
  SECOND_FILE,
  TALK,
} from '../../../tests/recordings.tsx';
import { choose, FILE, ID, next } from '../../../tests/telling.tsx';

const END = 'Готово ли е?';
const CONSENT = 'Кой е съгласен?';
const WRITE = 'Запиши съгласието';
const SLIP = 'Дай тази бележка на човека';
const OF_DONKA = 'Запиши съгласието на баба Донка';
const OF_ANA = 'Запиши съгласието на Ана';
const pathOf = (speaker: string) => `/api/v1/archive/items/${ID}/speakers/${speaker}/consent`;
const texts = {
  recording: textToAsk('recording', 'bg'),
  remembered: textToAsk('remembered', 'bg'),
  named: textToAsk('named', 'bg'),
};

type Talk = Parameters<typeof named>[0];
type Speaker = Talk['speakers'][number];

const given = (changes: object = {}) =>
  ({
    ...{ way: 'spoken', givenAt: '2026-12-20T10:00:00.000Z', worth: 'stands' },
    ...{ isNamed: false, heard: null },
    ...changes,
  }) as NonNullable<Speaker['consent']>;

const withThem = (...speakers: readonly Speaker[]) => named({ ...TALK, speakers: [...speakers] });

beforeEach(startAfresh);

async function ask(...speakers: readonly Speaker[]) {
  await openRecording(speakers.length > 0 ? withThem(...speakers) : named(TALK), END);
  press(`Промени: ${CONSENT}`);
  return screen.findByRole('heading', { name: CONSENT });
}

const sent = () =>
  answers.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => JSON.parse(init?.body as string) as { id: string; named: unknown });

describe('whoever is heard in a recording', () => {
  it('agrees with a tap if it is the contributor, and may let the name be seen', async () => {
    await ask();
    expect(screen.getAllByText('Още няма съгласие')).toHaveLength(2);
    press(OF_ANA);
    expect(document.activeElement?.textContent).toBe('Съгласие: Ана');
    expect(screen.getByText(texts.recording.text)).toBeTruthy();
    expect(screen.getByText(texts.named.text)).toBeTruthy();
    expect(screen.queryByText('Как се съгласи?')).toBeNull();
    expect(screen.queryByRole('button', { name: OF_DONKA })).toBeNull();
    await choose('Да, името може да се вижда');

    answer(201, { code: null });
    answer(200, withThem({ who: ana, consent: given({ way: 'tap', isNamed: true }) }));
    press('Давам съгласие');
    expect(await screen.findByText(/^Твоето съгласие, /u)).toBeTruthy();
    expect(screen.getByText('Името може да се вижда')).toBeTruthy();
    expect(answers.mock.calls.some(([path]) => path === pathOf(ANA))).toBe(true);
    const [consent] = sent();
    expect(consent).toEqual({
      ...{ id: expect.any(String) as string, purpose: 'recording', way: 'tap', language: 'bg' },
      ...{ textVersion: texts.recording.version, heard: null },
      named: { id: expect.any(String) as string, textVersion: texts.named.version },
    });
    expect((consent?.named as { id: string }).id).not.toBe(consent?.id);
    expect(document.activeElement?.textContent).toBe('Съгласия');
  });

  it('agrees aloud, and the contributor marks where', async () => {
    await ask();
    press(OF_DONKA);
    press(WRITE);
    expect(await alert()).toBe('Избери как се съгласи.');
    await choose(/^Чува се в записа/u);
    press(WRITE);
    expect(await screen.findByText(/^Отбележи къде в записа започва/u)).toBeTruthy();

    moveTo(40);
    press('Съгласието започва на Част 1, 0:40');
    expect(screen.getByText('Начало: Част 1, 0:40')).toBeTruthy();
    moveTo(12);
    press('Съгласието свършва на Част 1, 0:12');
    press(WRITE);
    expect(answers).toHaveBeenCalledOnce();
    press('Част 2');
    moveTo(50);
    press('Съгласието свършва на Част 2, 0:50');
    press(WRITE);
    expect(answers).toHaveBeenCalledOnce();
    press('Част 1');
    moveTo(65);
    press('Съгласието свършва на Част 1, 1:05');
    expect(screen.getByText('Край: Част 1, 1:05')).toBeTruthy();

    answer(400, { error: { code: 'bad_request', fields: ['body.heard.to'] } });
    press(WRITE);
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: WRITE })).toBeTruthy();
      expect(answers).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByText(/^Отбележи къде в записа започва/u)).toBeTruthy();

    answer(201, { code: '123456789012' });
    answer(
      200,
      withThem({ who: donka, consent: given({ heard: { file: FILE, from: 40, to: 65 } }) }),
    );
    press(WRITE);
    expect(await screen.findByRole('heading', { name: SLIP })).toBe(document.activeElement);
    expect(screen.getByText('1234 5678 9012')).toBeTruthy();
    expect(screen.getByText(texts.recording.text)).toBeTruthy();
    expect(sent().at(-1)).toMatchObject({
      ...{ way: 'spoken', heard: { file: FILE, from: 40, to: 65 }, named: null },
    });
    press('Бележката е дадена');
    expect(await screen.findByText(/^Съгласие на глас, /u)).toBeTruthy();
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    press('Чуй съгласието на баба Донка');
    expect(play).toHaveBeenCalledOnce();
  });

  it('may sign the words on paper instead', async () => {
    await ask();
    press(OF_DONKA);
    expect(screen.queryByText('Каза „да“ пред мен')).toBeNull();
    await choose(/^Подписа текста на хартия/u);
    expect(screen.queryByRole('button', { name: /^Съгласието започва/u })).toBeNull();
    await choose('Да, името може да се вижда');
    answer(201, { code: '123456789012' });
    answer(200, withThem({ who: donka, consent: given({ way: 'signed', isNamed: true }) }));
    press(WRITE);
    await screen.findByRole('heading', { name: SLIP });
    expect(
      screen.getByText(`${texts.recording.text} ${texts.named.text}`),
      'all that was agreed to',
    ).toBeTruthy();
    press('Бележката е дадена');
    expect(await screen.findByText(/^Съгласие с подпис, /u)).toBeTruthy();
  });

  it('who has died is agreed for by the family', async () => {
    const died = { ...donka, declared: 'deceased' as const };
    await ask(
      { who: died, consent: null },
      { who: { ...died, id: ANA, name: 'съседът Петко', relation: 'neighbour' }, consent: null },
    );
    press(OF_DONKA);
    expect(screen.getByText(texts.remembered.text)).toBeTruthy();
    expect(screen.queryByText(texts.named.text)).toBeNull();
    answer(201, { code: null });
    answer(503);
    press('Давам съгласие');
    await vi.waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Съгласия');
    });
    expect(sent()[0]).toMatchObject({ purpose: 'remembered', way: 'tap', named: null });

    press('Запиши съгласието на съседът Петко');
    await choose('Каза „да“ пред мен');
    expect(screen.queryByText(/^Чува се в записа/u)).toBeNull();
    answer(201, { code: '123456789012' });
    answer(503);
    press(WRITE);
    await screen.findByRole('heading', { name: SLIP });
    expect(sent()[1]).toMatchObject({ purpose: 'remembered', way: 'spoken', heard: null });
  });

  it('may have to agree again, or take it back', async () => {
    await ask(
      {
        who: donka,
        consent: given({ worth: 'overtaken', heard: { file: SECOND_FILE, from: 3, to: 9 } }),
      },
      { who: ana, consent: given({ way: 'tap', worth: 'ended' }) },
      { who: { ...donka, id: FILE, name: 'леля Мара' }, consent: given() },
    );
    expect(screen.getByText(/^Вече не важи, защото/u)).toBeTruthy();
    expect(screen.getByText('Оттеглено е.')).toBeTruthy();
    expect(screen.getByRole('button', { name: OF_DONKA })).toBeTruthy();
    expect(screen.getByRole('button', { name: OF_ANA })).toBeTruthy();
    press('Запиши ново съгласие на леля Мара');
    press('Отказ');
    expect(document.activeElement?.textContent).toBe('Съгласия');
  });
});

describe('a consent that is not written down yet', () => {
  it('holds the contributor back', async () => {
    const title = await ask();
    press(OF_DONKA);
    press('Напред');
    expect(await screen.findByText('Запиши съгласието или го откажи.')).toBeTruthy();
    expect(title.isConnected).toBe(true);
    press('Отказ');
    await next('За кого се говори?');
    expect(answers, 'nothing new to keep').toHaveBeenCalledOnce();
  });

  it('is sent again under the same number', async () => {
    await ask();
    press(OF_DONKA);
    await choose(/^Подписа текста на хартия/u);
    for (const [status, says] of [
      [503, 'Не успяхме да запишем съгласието. Опитай пак.'],
      [429, /^Твърде много съгласия наведнъж/u],
      [409, /^Нещо се промени междувременно/u],
    ] as const) {
      answer(status, { error: { code: 'conflict' } });
      press(WRITE);
      expect(await screen.findByText(says)).toBeTruthy();
    }
    expect(new Set(sent().map(({ id }) => id)).size).toBe(1);
  });

  it('can be read by everybody', async () => {
    await ask();
    press(OF_DONKA);
    await choose(/^Чува се в записа/u);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });
});
