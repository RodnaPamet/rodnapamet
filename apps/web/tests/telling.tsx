import type { DraftWish, OwnItemPage } from '@rodnapamet/contracts';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Page from '../app/[locale]/prinos/zapis/page.tsx';
import { answer, answers, press } from './answers.ts';
import { show } from './show.tsx';

export const ID = '018f0000-0000-7000-8000-000000000402';
export const FILE = '018f0000-0000-7000-8000-000000000403';

export const EMPTY: OwnItemPage['facts'] = {
  ...{ kind: 'photo', title: null, description: null, dated: null, date: null, settlements: [] },
  ...{ holder: null, institution: null, source: null, rights: null, rightsNote: null },
  ...{ language: null, showsLiving: null },
};
export const TOLD: OwnItemPage['facts'] = {
  ...{ ...EMPTY, title: 'Жътва край реката', dated: 'около 1935' },
  ...{ date: { edtf: '1935~', calendar: null }, settlements: ['11'] },
  ...{ holder: 'contributor', rights: 'own_work', showsLiving: false },
};
export const DRAFT = {
  ...{ state: 'draft', changedAt: '2026-12-20T10:00:00.000Z', facts: EMPTY, places: [] },
  mentions: [],
  ...{ consents: [], giver: null, givers: [], interview: null, decision: null },
  files: [
    {
      id: FILE,
      type: 'image/jpeg',
      size: 9,
      state: 'ready',
      views: ['small', 'medium'],
      hidden: [],
      muted: [],
    },
  ],
};
export const WHOLE = {
  ...{ ...DRAFT, facts: TOLD },
  places: [{ id: '11', name: 'Трявна', kind: 'town', municipality: 'Трявна' }],
  mentions: [{ id: ID, role: 'shown', name: 'баба Гана', declared: 'deceased', diedIn: 1951 }],
};

/** Opens the page of an item that the server tells like this. */
export async function open(item: object, heading: string) {
  location.hash = `#${ID}`;
  answer(200, item);
  show(<Page />);
  await screen.findByRole('heading', { name: heading });
}

/** What the page has sent to be kept, the last time. */
export const kept = () => {
  const [, init] = answers.mock.calls.findLast(([, sent]) => sent?.method === 'PUT') ?? [];
  return JSON.parse(init?.body as string) as DraftWish;
};
export const next = async (heading: string) => {
  answer(200, {});
  press('Напред');
  await screen.findByRole('heading', { name: heading });
};
export const choose = (name: string | RegExp) => userEvent.click(screen.getByLabelText(name));
