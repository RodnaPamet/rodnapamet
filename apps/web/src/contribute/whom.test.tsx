// @vitest-environment jsdom
import { textToAsk } from '@rodnapamet/core/consent/texts';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { alert, answer, asked, press, startAfresh } from '../../tests/answers.ts';
import { TOLD, WHOLE, choose, kept, next, open } from '../../tests/telling.tsx';

const WHOM = 'За кого изпращаш снимката?';
const RIGHTS = 'Чия е снимката?';
const OWN = 'За мен или за моето семейство';
const OTHER = 'За друг човек, който ме помоли';
const WRITE = 'Запиши съгласието';
const { text, version } = textToAsk('lent', 'bg');

const FIRST = '018f0000-0000-7000-8000-000000000501';
const SECOND = '018f0000-0000-7000-8000-000000000502';
const GIVERS = [
  { id: SECOND, way: 'signed', givenAt: '2026-12-21T16:30:00.000Z' },
  { id: FIRST, way: 'spoken', givenAt: '2026-12-20T10:00:00.000Z' },
];
const LAST = 'За човека, който се съгласи на 21 декември 2026 г. в 18:30';

beforeEach(startAfresh);

/** Opens the question of a draft in which everything else is answered. */
async function ask(changes: object = {}) {
  await open({ ...WHOLE, ...changes }, 'Готово ли е?');
  press(`Промени: ${WHOM}`);
}

const isChosen = (name: string) => screen.getByLabelText<HTMLInputElement>(name).checked;

describe('a photograph of somebody else', () => {
  it('is asked about before we ask whose it is', async () => {
    await ask({ facts: { ...TOLD, holder: null } });
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
    press('Напред');
    expect(await alert()).toBe('Избери за кого изпращаш снимката.');
    expect(screen.queryByText(text)).toBeNull();

    await choose(OWN);
    expect(screen.queryByRole('alert')).toBeNull();
    await next(RIGHTS);
    expect(kept().giver).toBeNull();
  });

  it('needs their consent, and they get a slip for it', async () => {
    await ask();
    expect(isChosen(OWN)).toBe(true);
    await choose(OTHER);
    expect(screen.getByText(text)).toBeTruthy();
    press('Напред');
    expect(await alert()).toBe('Запиши съгласието или избери друг отговор.');
    expect(document.activeElement?.textContent).toBe(WRITE);
    await choose('Каза „да“ пред мен');
    expect(screen.queryByRole('alert')).toBeNull();

    answer(201, { code: '123456789012' });
    press(WRITE);
    const slip = await screen.findByRole('heading', { name: 'Дай тази бележка на човека' });
    expect(document.activeElement).toBe(slip);
    expect(asked()).toEqual([
      'POST /api/v1/archive/givers',
      { id: expect.any(String) as string, way: 'spoken', textVersion: version, language: 'bg' },
    ]);
    expect(screen.getByText('1234 5678 9012')).toBeTruthy();
    expect(screen.getByText(text)).toBeTruthy();
    const { id } = asked()[1] as { readonly id: string };

    press('Бележката е дадена');
    expect(document.activeElement?.textContent).toMatch(/^Съгласието е записано/u);
    expect(isChosen(OTHER)).toBe(false);
    expect(screen.queryByText(text)).toBeNull();
    await next(RIGHTS);
    expect(kept().giver).toBe(id);
    press('Назад');
    expect(screen.getByRole<HTMLInputElement>('radio', { checked: true }).value).toBe(id);
  });

  it('can be one of many, and then nobody is asked again', async () => {
    await ask({ givers: GIVERS });
    await choose(LAST);
    await next(RIGHTS);
    expect(kept().giver).toBe(SECOND);
  });

  it('says at the end for whom it is', async () => {
    await open({ ...WHOLE, giver: SECOND, givers: GIVERS }, 'Готово ли е?');
    expect(screen.getByText(LAST)).toBeTruthy();
    press(`Промени: ${WHOM}`);
    expect(isChosen(LAST)).toBe(true);
  });

  it('is asked about again if they have changed their mind', async () => {
    await ask({ giver: '018f0000-0000-7000-8000-000000000509', givers: GIVERS });
    expect(screen.getByText(/оттегли съгласието си/u)).toBeTruthy();
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
    await choose(OTHER);
    await choose(/Подписа текста на хартия/u);
    answer(201, { code: '123456789012' });
    press(WRITE);
    await screen.findByText('1234 5678 9012');
    press('Бележката е дадена');
    expect(screen.queryByText(/оттегли съгласието си/u)).toBeNull();
    await next(RIGHTS);
  });

  it('is not kept if they change their mind at this moment', async () => {
    await ask({ givers: GIVERS });
    await choose(LAST);
    answer(400, { error: { code: 'invalid', fields: ['giver'] } });
    press('Напред');
    expect(await screen.findByText(/оттегли съгласието си/u)).toBeTruthy();
    await choose(OWN);
    await next(RIGHTS);
    expect(kept().giver).toBeNull();
  });
});
