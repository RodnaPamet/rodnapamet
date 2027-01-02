// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addresses,
  alert,
  answer,
  answers,
  asked,
  fill,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { RecogniseLink } from './RecogniseLink.tsx';

const PATH = '/api/v1/archive/items/0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80/recognitions';
const MINE = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a99';
const QUESTION = 'Кого познавате на снимката?';
const LINK = 'Познавате ли някого?';
const NAMED = {
  ...{ id: MINE, name: 'Петър Примеров', bornIn: 1903, diedIn: 1978 },
  ...{ x: 250, y: 500, knownFrom: 'relative' },
};
const none = { recognitions: [] };

const start = () => {
  show(
    <RecogniseLink
      path={PATH}
      picture="/pages/1/views/medium"
      title="Жътва край Белица"
      home="/"
      language="bg"
      children={LINK}
    />,
  );
  fireEvent.click(screen.getByRole('link', { name: LINK }));
};
const open = async (own: object = none) => {
  answer(200, own);
  start();
  await screen.findByRole('form', { name: QUESTION });
};
/** Somebody at a quarter of the width and in the middle of the height. */
const touch = () => {
  const frame = screen.getByAltText('Жътва край Белица').parentElement;
  if (!frame) throw new Error('There is no picture.');
  frame.getBoundingClientRect = () => new DOMRect(0, 0, 400, 200);
  fireEvent.click(frame, { clientX: 100, clientY: 100 });
};
const say = () => {
  fill(/Кой е това/u, 'Петър Примеров');
  fill(/Година на раждане/u, '1903');
  fireEvent.click(screen.getByLabelText('От рода ми е'));
  fireEvent.click(screen.getByLabelText(/вече е починал/u));
};
const send = () => fireEvent.submit(screen.getByRole('form', { name: QUESTION }));

// It comes only once somebody wants it, and a slow computer needs its time for that.
beforeAll(async () => {
  await import('./Recognise.tsx');
});
beforeEach(startAfresh);

describe('whoever knows somebody in a picture', () => {
  it('finds a link to where one signs in until the form is there', () => {
    show(<RecogniseLink path={PATH} picture="" title="" home="/" language="bg" children={LINK} />);
    expect(screen.getByRole('link', { name: LINK }).getAttribute('href')).toBe('/#Login');
    expect(answers).not.toHaveBeenCalled();
  });

  it('has to be signed in', async () => {
    answer(401);
    start();
    const way = await screen.findByRole('link', { name: 'Влезте или се регистрирайте' });
    expect(way.getAttribute('href')).toBe('/#Login');
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('touches the person and says who it is', async () => {
    await open();
    touch();
    say();
    answer(201);
    answer(200, { recognitions: [NAMED] });
    send();
    expect(await screen.findByText(/^Благодарим!/u)).toBeTruthy();
    expect(answers.mock.calls[1]?.[0]).toBe(PATH);
    expect(JSON.parse(answers.mock.calls[1]?.[1]?.body as string)).toEqual({
      ...{ name: 'Петър Примеров', bornIn: 1903, diedIn: null, x: 250, y: 500 },
      ...{ knownFrom: 'relative', id: expect.any(String) as string },
    });
    // The next person starts with an empty form.
    expect(screen.getByLabelText<HTMLInputElement>(/Кой е това/u).value).toBe('');
    expect(
      await screen.findByRole('button', { name: 'Вземете обратно: Петър Примеров' }),
    ).toBeTruthy();
  });

  it('can move the mark with the keyboard instead', async () => {
    await open();
    fill('Наляво или надясно', '700');
    fill('Нагоре или надолу', '300');
    say();
    answer(201);
    answer(200, none);
    send();
    await screen.findByText(/^Благодарим!/u);
    expect(answers.mock.calls[1]?.[1]?.body).toContain('"x":700,"y":300');
  });

  it('hears what is missing before anything is sent', async () => {
    await open();
    fill(/Кой е това/u, 'Петър 7523169263');
    fill(/Година на раждане/u, '03');
    fill(/Година на смъртта/u, 'май');
    send();
    expect(await screen.findByText('Покажете къде на снимката е човекът.')).toBeTruthy();
    for (const mistake of [
      'Напишете името, без ЕГН.',
      'Напишете година като 1903.',
      'Напишете година след раждането, например 1978.',
    ]) {
      expect(screen.getByText(mistake)).toBeTruthy();
    }
    expect(document.activeElement).toBe(screen.getByLabelText(/Наляво или надясно/u));
    expect(addresses()).toEqual([PATH]);
  });

  it('hears what the server finds wrong', async () => {
    await open();
    touch();
    say();
    answer(400, { error: { fields: ['body.diedIn'] } });
    send();
    expect(await screen.findByText('Напишете година след раждането, например 1978.')).toBeTruthy();
  });

  it.each([
    [404, 'Вече не може да се отговори тук. Презаредете страницата.'],
    [429, /^Има още много хора/u],
    [500, 'Не успяхме. Опитайте пак.'],
  ])('hears that it did not work after the answer %i', async (status, words) => {
    await open();
    touch();
    say();
    answer(status);
    send();
    expect(await alert()).toMatch(words);
    // What they have written is still there.
    expect(screen.getByLabelText<HTMLInputElement>(/Кой е това/u).value).toBe('Петър Примеров');
  });

  it('sends the same words under the same number once more', async () => {
    await open();
    touch();
    say();
    answer(500);
    send();
    await alert();
    const first = asked()[1];
    answer(201);
    answer(200, none);
    send();
    await screen.findByText(/^Благодарим!/u);
    expect(JSON.parse(answers.mock.calls[2]?.[1]?.body as string)).toEqual(first);
  });

  it('signs in again when nobody is signed in any more', async () => {
    await open();
    touch();
    say();
    answer(401);
    answer(401);
    send();
    expect(await screen.findByText(/трябва да влезете в профила си/u)).toBeTruthy();
  });

  it('takes back what nobody has decided yet', async () => {
    await open({ recognitions: [NAMED] });
    answer(200);
    answer(200, none);
    press('Вземете обратно: Петър Примеров');
    expect(await screen.findByText(/^Взехте го обратно/u)).toBeTruthy();
    expect(answers.mock.calls[1]?.slice(0, 1)).toEqual([`${PATH}/${MINE}`]);
    expect(answers.mock.calls[1]?.[1]?.method).toBe('DELETE');
    await expect.poll(() => screen.queryByText('Чакат отговор')).toBeNull();
  });
});
