// @vitest-environment jsdom
import { listTakedowns } from '@rodnapamet/contracts';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addresses, answer, press, startAfresh } from '../../../tests/answers.ts';
import { show } from '../../../tests/show.tsx';

const DOWN = {
  ...{ item: '018f0000-0000-7000-8000-000000000501', kind: 'photo', title: 'Жътва край реката' },
  ...{ sentAt: '2026-12-14T08:10:00.000Z', takenDownAt: '2026-12-20T10:00:00.000Z' },
  ...{ ground: 'law', cause: 'report', removedAt: null },
  explanation: 'Вижда се детето на съседите.\n\nТе не са съгласни.',
};
const GONE = {
  ...{ ...DOWN, item: '018f0000-0000-7000-8000-000000000502', kind: 'audio', title: null },
  ...{ ground: 'rules', cause: 'team', explanation: 'Това е песен от радиото.' },
  removedAt: '2026-12-21T10:00:00.000Z',
};

/** The part as the page shows it, loaded anew for each test. */
async function takenDown() {
  vi.resetModules();
  const { TakenDown } = await import('./TakenDown.tsx');
  const missing = {
    ...{ loading: 'Зареждаме…', notLoaded: 'Не дойде.', again: 'Опитай пак' },
    ...{ notYou: 'Влез отново.', signIn: 'Вход' },
  };
  return show(<TakenDown path={listTakedowns.path} home="/vhod" missing={missing} language="bg" />);
}

beforeEach(startAfresh);
afterEach(() => {
  vi.doUnmock('./words.ts');
});

describe('what our team has taken down', () => {
  it('stands with its reasons, and with what one can do about it', async () => {
    answer(200, { takedowns: [DOWN] });
    await takenDown();
    expect(await screen.findByText('Жътва край реката')).toBeTruthy();
    expect(screen.getByText(/^Изпратено на 14 декември 2026/u)).toBeTruthy();
    expect(screen.getByText(/^От 20 декември 2026 г\. не се вижда на сайта\./u)).toBeTruthy();
    expect(screen.getByText('Причината е нарушение на закона.')).toBeTruthy();
    expect(screen.getByText('Научихме за това от сигнал.')).toBeTruthy();
    expect(screen.getByText('Те не са съгласни.')).toBeTruthy();
    expect(screen.getByText(/пиши ни на dom@rodnapamet\.bg до шест месеца/u)).toBeTruthy();
    expect(screen.queryByText(/^Махнатото завинаги/u)).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('says when something is gone for good, without a title too', async () => {
    answer(200, { takedowns: [GONE] });
    await takenDown();
    expect(await screen.findByText('Запис')).toBeTruthy();
    expect(screen.getByText(/^Махнато завинаги на 21 декември 2026/u)).toBeTruthy();
    expect(screen.getByText('Забелязахме го сами.')).toBeTruthy();
    expect(screen.getByText(/^Махнатото завинаги не можем да върнем\./u)).toBeTruthy();
  });

  it.each([
    [200, { takedowns: [] }],
    [401, {}],
  ])('is not spoken of when there is nothing to say (%i)', async (status, body) => {
    answer(status, body);
    const { container } = await takenDown();
    await act(() => Promise.resolve());
    expect(container.textContent).toBe('');
  });

  it('is asked for again when it has not come', async () => {
    answer(500);
    await takenDown();
    expect(await screen.findByText('Не дойде.')).toBeTruthy();
    answer(200, { takedowns: [DOWN] });
    press('Опитай пак');
    expect(await screen.findByText('Жътва край реката')).toBeTruthy();
    expect(addresses()).toEqual([listTakedowns.path, listTakedowns.path]);
  });

  it('says the same when its words have not come', async () => {
    vi.doMock('./words.ts', () => Promise.reject(new Error('No connection')));
    answer(200, { takedowns: [DOWN] });
    await takenDown();
    expect(await screen.findByText('Не дойде.')).toBeTruthy();
    expect(screen.queryByText('Жътва край реката')).toBeNull();
  });
});
