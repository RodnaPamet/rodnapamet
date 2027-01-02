// @vitest-environment jsdom
import type { StandingConsent } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as page from '../../app/[locale]/ekip/saglasiya/page.tsx';
import {
  addresses,
  alert,
  answer,
  asked,
  dialog,
  fill,
  press,
  startAfresh,
} from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';

beforeAll(teachDialogs);
beforeEach(startAfresh);

const SEARCHES = '/api/v1/staff/consent-searches';
const REASON = 'Обади се днес и иска да оттегли всичко';
const PHOTO_ID = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b23';
const RECORDING: StandingConsent = {
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b21',
  purpose: 'recording',
  text: 'Съгласен съм разговорът ни да се запише.',
  language: 'bg',
  way: 'spoken',
  givenAt: '2026-12-20T10:00:00.000Z',
  item: null,
};
const PHOTO: StandingConsent = {
  ...RECORDING,
  id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5b22',
  purpose: 'photo',
  text: 'Съгласен съм снимката ми да се вижда.',
  item: { id: PHOTO_ID, title: 'Жътва край реката' },
};

/** Opens the page as one of our team, who then looks for somebody. */
async function lookFor(who: string, status: number, body: object = {}) {
  answer(200, {
    roles: ['moderator'],
    sessions: [],
    profile: null,
    broughtOver: null,
    leavesAt: null,
    suspension: null,
  });
  show(<page.default />);
  await screen.findByRole('form', { name: 'Съгласия по телефона' });
  fill('Код, имейл, телефон, номер на профил или адрес на страница', who);
  fill('Причина', REASON);
  answer(status, body);
  press('Търси');
}

describe('somebody who calls', () => {
  it.each([
    ['1234 5678 9012', { by: 'code', code: '123456789012' }],
    ['0888 123 456', { by: 'phone', phone: '+359888123456' }],
    ['rada@example.com', { by: 'email', email: 'rada@example.com' }],
    [`https://www.rodnapamet.bg/arhiv/${PHOTO_ID}`, { by: 'item', item: PHOTO_ID }],
  ])('is found by %s, with the reason written down', async (who, wish) => {
    await lookFor(who, 200, { consents: [RECORDING, PHOTO] });
    await screen.findByText('Тези съгласия са в сила.');
    expect(asked()).toEqual([`POST ${SEARCHES}`, { ...wish, reason: REASON }]);
    expect(screen.getByText(RECORDING.text)).toBeDefined();
    expect(document.activeElement?.textContent).toContain(PHOTO.text);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('has one consent after the other taken back', async () => {
    await lookFor('rada@example.com', 200, { consents: [RECORDING, PHOTO] });
    await screen.findByText(RECORDING.text);
    for (const { id, text } of [RECORDING, PHOTO]) {
      const [button] = screen.getAllByRole('button', { name: /^Оттегли/u });
      button?.click();
      await screen.findByRole('dialog');
      answer(200);
      press('Оттегли', dialog());
      await expect.poll(() => screen.queryByText(text)).toBeNull();
      expect(asked()).toEqual([`DELETE /api/v1/staff/consents/${id}`]);
    }
    expect(screen.getByText('Няма съгласие, което да се оттегли.')).toBeDefined();
    expect(screen.queryByText('Тези съгласия са в сила.')).toBeNull();
  });

  it('may have agreed to nothing', async () => {
    await lookFor('rada@example.com', 200, { consents: [] });
    expect(await screen.findByText('Няма съгласие, което да се оттегли.')).toBeDefined();
  });

  it('may have taken it back already in the meantime', async () => {
    await lookFor('rada@example.com', 200, { consents: [PHOTO] });
    await screen.findByText(PHOTO.text);
    press('Оттегли');
    answer(404);
    answer(200, {
      roles: ['moderator'],
      sessions: [],
      profile: null,
      broughtOver: null,
      leavesAt: null,
      suspension: null,
    });
    press('Оттегли', dialog());
    expect(await screen.findByText('Няма съгласие, което да се оттегли.')).toBeDefined();
  });
});

describe('the search', () => {
  it('asks nothing before it knows whom to look for, and why', async () => {
    await lookFor('Рада Петрова', 200);
    expect(await screen.findByText(/^Това не е код от 12 цифри/u)).toBeDefined();
    expect(addresses()).toHaveLength(1);

    fill('Код, имейл, телефон, номер на профил или адрес на страница', 'rada@example.com');
    fill('Причина', 'Каза, че е 7523169263 и пита');
    press('Търси');
    expect(await screen.findByText(/^Провери причината/u)).toBeDefined();
    expect(addresses()).toHaveLength(1);
  });

  it('shows what the server does not take', async () => {
    await lookFor('rada@example.com', 400, {
      error: { code: 'bad_request', fields: ['body.reason'] },
    });
    expect(await screen.findByText(/^Провери причината/u)).toBeDefined();
    answer(429);
    press('Търси');
    expect(await alert()).toMatch(/^Това бяха много опити/u);
  });

  it('is only for our team', async () => {
    answer(200, {
      roles: [],
      sessions: [],
      profile: null,
      broughtOver: null,
      leavesAt: null,
      suspension: null,
    });
    show(<page.default />);
    expect(await screen.findByText(/^Тази страница е за екипа ни/u)).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });
});
