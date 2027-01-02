// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { press } from '../../../tests/answers.ts';
import { show } from '../../../tests/show.tsx';
import type * as Module from './Returned.tsx';

type Own = ComponentProps<typeof Module.Returned>['own'];

const BACK: NonNullable<Own['decision']> = {
  ...{ decidedAt: '2026-12-21T10:00:00.000Z', outcome: 'sent_back' },
  ...{ reasons: ['living_person', 'facts_unclear'], words: 'Кое е детето отпред?' },
};

/** The part as the page shows it, loaded anew for each test. */
async function returned(decision: Own['decision'], about: Partial<Own> = {}) {
  vi.resetModules();
  const { Returned } = await import('./Returned.tsx');
  const missing = {
    ...{ loading: 'Зареждаме…', notLoaded: 'Не дойде.', again: 'Опитай пак' },
    ...{ notYou: 'Влез отново.', signIn: 'Вход' },
  };
  const own: Own = { state: 'draft', covered: null, decision, ...about };
  show(<Returned own={own} home="/vhod" missing={missing} language="bg" />);
}

afterEach(() => {
  vi.doUnmock('./words.ts');
});

describe('why something has come back', () => {
  it('is told with the day, each reason and the words of our team', async () => {
    await returned(BACK);
    expect(screen.getByText('Зареждаме…')).toBeTruthy();
    expect(await screen.findByText(/21 декември 2026/u)).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(/Кое е детето отпред\?/u)).toBeTruthy();
  });

  it('is told without words when there are none', async () => {
    await returned({ ...BACK, reasons: ['double'], words: null });
    expect(await screen.findAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(/Кое е детето/u)).toBeNull();
  });

  it.each([null, { ...BACK, outcome: 'published' as const, reasons: [], words: null }])(
    'says nothing about what has not come back',
    async (decision) => {
      await returned(decision);
      expect(screen.queryByText('Зареждаме…')).toBeNull();
      expect(screen.queryByRole('listitem')).toBeNull();
    },
  );

  it('says nothing about it once it is sent again', async () => {
    await returned(BACK, { state: 'in_review' });
    expect(screen.queryByText('Зареждаме…')).toBeNull();
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('can be asked for again when it did not come', async () => {
    vi.doMock('./words.ts', () => Promise.reject(new Error('no connection')));
    await returned(BACK);
    expect(await screen.findByText('Не дойде.')).toBeTruthy();
    vi.doUnmock('./words.ts');
    press('Опитай пак');
    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
  });
});

describe('what our team has hidden in it', () => {
  const covered: Own['covered'] = {
    at: '2026-12-20T10:00:00.000Z',
    reasons: ['living_person', 'personal_number'],
  };

  it.each(['draft', 'in_review', 'published', 'hidden'] as const)(
    'is told with the day and each reason while the item is "%s"',
    async (state) => {
      await returned(null, { state, covered });
      expect(await screen.findByText(/^Скрихме .* на 20 декември 2026 г\.$/u)).toBeTruthy();
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(screen.getByText('Само ти можеш да го промениш.')).toBeTruthy();
    },
  );

  it('stands before why it has come back', async () => {
    await returned(BACK, { covered });
    expect(await screen.findAllByRole('listitem')).toHaveLength(4);
    expect(screen.getAllByText(/декември 2026/u).map((line) => line.textContent)).toEqual([
      expect.stringMatching(/^Скрихме/u),
      expect.stringMatching(/^Върнахме/u),
    ]);
  });
});
