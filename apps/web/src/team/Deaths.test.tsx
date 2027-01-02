// @vitest-environment jsdom
import type { Deaths, OpenedDeath } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import * as page from '../../app/[locale]/ekip/pochinali/page.tsx';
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

beforeEach(startAfresh);

const ID = '3f2a91bc-5b6d-4e8f-9a0b-1c2d3e4f5b05';
const ITEM = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80';
const LIST = '/api/v1/staff/deaths';
const LISTED: Deaths['deaths'][number] = {
  ...{ id: ID, role: 'shown' },
  item: { id: ITEM, kind: 'photo', title: 'Жътва край реката' },
};
const OPENED: OpenedDeath = { ...LISTED, name: 'баба Донка', bornIn: 1930, diedIn: null };
const NOBODY = 'Никой не чака потвърждение.';

async function enter(deaths: Deaths['deaths'] = [LISTED]) {
  answer(200, { roles: ['moderator'] });
  answer(200, { deaths, next: null });
  answer(200, { recognitions: [], next: null });
  show(<page.default />);
  await waitFor(() => {
    expect(addresses()).toHaveLength(3);
    expect(screen.queryByText('Четем списъка…')).toBeNull();
  });
}

async function open() {
  await enter();
  answer(200, OPENED);
  press('Отвори човека в „Жътва край реката“');
  await screen.findByText('баба Донка');
}

describe('those who are said to have died', () => {
  it('are listed by where they are, and not by name', async () => {
    await enter([LISTED, { ...LISTED, id: ITEM, item: { ...LISTED.item, title: null } }]);
    const [first, second] = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(first).toContain('Жътва край реката');
    expect(first).toContain('вижда се');
    expect(second).toContain('Без заглавие');
    const [link] = screen.getAllByRole('link', { name: 'Жътва край реката' });
    expect(link?.getAttribute('href')).toBe(`/arhiv/${ITEM}`);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('may be nobody', async () => {
    await enter([]);
    expect(screen.getByText(NOBODY)).toBeTruthy();
  });

  it('are told by name to whoever opens them', async () => {
    await open();
    expect(asked()).toEqual([`POST ${LIST}/${ID}/openings`]);
    const facts = screen.getAllByRole('definition').map(({ textContent }) => textContent);
    expect(facts).toEqual(['баба Донка', '1930', 'не е казана', 'вижда се', 'Жътва край реката']);
    expect(await accessibilityProblems(document.body)).toEqual([]);
    answer(200, { deaths: [], next: null });
    press('Към целия списък');
    await screen.findByText(NOBODY);
  });
});

describe('the confirmation', () => {
  it('says how one of us knows it', async () => {
    await open();
    fill('Откъде го знаеш', 'printed');
    answer(200, {});
    answer(200, { deaths: [], next: null });
    press('Потвърди');
    await screen.findByText('Потвърдено е. Името вече се вижда.');
    await screen.findByText(NOBODY);
    const [to, sent] = answers.mock.calls.at(-2) ?? [];
    expect(to).toBe(`${LIST}/${ID}/confirmation`);
    expect(JSON.parse(sent?.body as string)).toEqual({ knownFrom: 'printed' });
  });

  it('may come too late', async () => {
    await open();
    fill('Откъде го знаеш', 'known');
    answer(409);
    press('Потвърди');
    expect(await alert()).toContain('Вече няма какво да се потвърди.');
  });
});
