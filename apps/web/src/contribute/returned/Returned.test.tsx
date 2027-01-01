// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { press } from '../../../tests/answers.ts';
import { show } from '../../../tests/show.tsx';
import type * as Module from './Returned.tsx';

type Decision = ComponentProps<typeof Module.Returned>['decision'];

const BACK: Decision = {
  ...{ decidedAt: '2026-12-21T10:00:00.000Z', outcome: 'sent_back' },
  ...{ reasons: ['living_person', 'facts_unclear'], words: 'Кое е детето отпред?' },
};

/** The part as the page shows it, loaded anew for each test. */
async function returned(decision: Decision) {
  vi.resetModules();
  const { Returned } = await import('./Returned.tsx');
  const missing = {
    ...{ loading: 'Зареждаме…', notLoaded: 'Не дойде.', again: 'Опитай пак' },
    ...{ notYou: 'Влез отново.', signIn: 'Вход' },
  };
  show(<Returned decision={decision} home="/vhod" missing={missing} language="bg" />);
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

  it('can be asked for again when it did not come', async () => {
    vi.doMock('./words.ts', () => Promise.reject(new Error('no connection')));
    await returned(BACK);
    expect(await screen.findByText('Не дойде.')).toBeTruthy();
    vi.doUnmock('./words.ts');
    press('Опитай пак');
    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
  });
});
