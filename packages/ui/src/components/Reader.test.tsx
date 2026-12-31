// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { Reader } from './Reader.tsx';

const WORDS = {
  close: 'Затвори',
  back: 'Назад',
  on: 'Напред',
  closer: 'Отблизо',
  farther: 'По-далеч',
};
const BOOK = { page: 'Страница', of: 'от 6', two: 'Две страници', text: 'Текст' };

/** Six pages, opened at one of them. */
function Book({ from = 1, onTurn }: { from?: number; onTurn?: (page?: number) => void }) {
  const [at, setAt] = useState<number | undefined>(from);
  return (
    <Reader
      title="Летопис"
      count={6}
      at={at}
      onTurn={(page) => {
        setAt(page);
        onTurn?.(page);
      }}
      pageAt={(page) => ({ name: `Страница ${String(page)} от 6`, ratio: 0.7 })}
      picture={(page, isClose) => (
        <img src={`/${String(page)}${isClose ? 'l' : 'm'}.webp`} alt={String(page)} />
      )}
      words={WORDS}
      book={BOOK}
      text={(page) => <p>Написаното на {page}</p>}
    >
      <button type="button">Споделете</button>
    </Reader>
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const shown = () => screen.getAllByRole('img').map((picture) => picture.getAttribute('src'));
const stage = () => screen.getByRole('group');

describe('Reader', () => {
  it('can be used without seeing it, as pictures and as text', async () => {
    const { container } = render(<Book />);
    expect(await accessibilityProblems(container)).toEqual([]);
    await userEvent.click(button('Текст'));
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  it('turns the pages and says where one is', async () => {
    render(<Book from={5} />);
    expect(screen.getByRole('status').textContent).toBe('Страница 5 от 6');
    await userEvent.click(button('Напред'));
    await userEvent.click(button('Напред'));
    expect(screen.getByRole('status').textContent).toBe('Страница 6 от 6');
    expect(shown()).toEqual(['/6m.webp']);
    await userEvent.click(button('Назад'));
    expect(shown()).toEqual(['/5m.webp']);
  });

  it('keeps the button under the finger that has nowhere to go', () => {
    render(<Book />);
    expect(button('Назад').getAttribute('aria-disabled')).toBe('true');
    expect(button('Напред').getAttribute('aria-disabled')).toBe('false');
  });

  it('goes to the page whose number somebody writes', async () => {
    render(<Book />);
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Страница' });
    const write = async (words: string) => {
      await userEvent.clear(field);
      await userEvent.type(field, words);
    };
    await write('4{Enter}');
    expect(shown()).toEqual(['/4m.webp']);
    await write('99');
    await userEvent.tab();
    expect(shown()).toEqual(['/6m.webp']);
    for (const nonsense of ['пета', '0', '-2', '1.5']) {
      await write(`${nonsense}{Enter}`);
      expect(field.value).toBe('6');
    }
  });

  it('follows the arrow keys, except while one looks closely', async () => {
    render(<Book />);
    stage().focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowLeft}');
    expect(shown()).toEqual(['/2m.webp']);
    await userEvent.click(button('Отблизо'));
    stage().focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(shown()).toEqual(['/2l.webp']);
  });

  it('comes closer in two steps and goes back the same way', async () => {
    render(<Book />);
    const size = () =>
      (stage().firstElementChild as HTMLElement).style.getPropertyValue('--closer');
    expect(screen.queryByRole('button', { name: 'По-далеч' })).toBeNull();
    await userEvent.click(button('Отблизо'));
    const [first, second] = [size(), (await userEvent.click(button('Отблизо')), size())];
    expect(Number(first)).toBeGreaterThan(1);
    expect(Number(second)).toBeGreaterThan(Number(first));
    await userEvent.click(button('Отблизо'));
    expect(size()).toBe(second);
    await userEvent.click(button('По-далеч'));
    expect(size()).toBe(first);
    await userEvent.click(button('По-далеч'));
    expect(size()).toBe('1');
    // The button that was pressed is gone, so the keyboard goes on from its neighbour.
    expect(document.activeElement).toBe(button('Отблизо'));
  });

  it('keeps the place that one looks at while coming closer', async () => {
    render(<Book />);
    const at = () => [stage().scrollLeft, stage().scrollTop].map(Math.round);
    const whole = () =>
      1000 * Number((stage().firstElementChild as HTMLElement).style.getPropertyValue('--closer'));
    Object.defineProperties(stage(), {
      scrollWidth: { get: whole },
      scrollHeight: { get: whole },
      clientWidth: { value: 400 },
      clientHeight: { value: 600 },
    });
    await userEvent.click(button('Отблизо'));
    expect(at()).toEqual([900, 800]);
    // Now a quarter of the width lies in the middle of the screen.
    stage().scrollLeft = 350;
    stage().scrollTop = 250;
    await userEvent.click(button('Отблизо'));
    expect(at()).toEqual([675, 575]);
    await userEvent.click(button('По-далеч'));
    expect(at()).toEqual([350, 250]);
    // Another page begins from its own middle.
    await userEvent.click(button('Напред'));
    await userEvent.click(button('Отблизо'));
    expect(at()).toEqual([900, 800]);
  });

  it('lets a mouse take hold of a large picture', async () => {
    render(<Book />);
    let held: number | undefined;
    Object.assign(stage(), {
      setPointerCapture: (id: number) => {
        held = id;
      },
      hasPointerCapture: (id: number) => id === held,
    });
    const picture = () => screen.getByRole('img');
    const fire = (type: string, target: Element, how: object) => {
      const event = new MouseEvent(type, { bubbles: true });
      for (const [name, value] of Object.entries({ pointerId: 1, ...how })) {
        Object.defineProperty(event, name, { value });
      }
      fireEvent(target, event);
    };
    const press = (target: Element, how: object) => {
      fire('pointerdown', target, { pointerType: 'mouse', ...how });
    };
    const move = () => {
      fire('pointermove', stage(), { movementX: -30, movementY: -40 });
      return [stage().scrollLeft, stage().scrollTop];
    };
    press(picture(), {});
    expect(held).toBeUndefined();
    await userEvent.click(button('Отблизо'));
    for (const [target, how] of [
      [picture(), { pointerType: 'touch' }],
      [stage(), {}],
    ] as const) {
      press(target, how);
      expect(move()).toEqual([0, 0]);
    }
    press(picture(), {});
    expect(move()).toEqual([30, 40]);
    // The browser would carry the picture itself away.
    expect(fireEvent.dragStart(picture())).toBe(false);
  });

  it('lays two pages side by side, with the first alone like a cover', async () => {
    render(<Book />);
    await userEvent.click(button('Две страници'));
    expect(shown()).toEqual(['/1m.webp']);
    await userEvent.click(button('Напред'));
    expect(shown()).toEqual(['/2m.webp', '/3m.webp']);
    expect(screen.getByRole('status').textContent).toBe('Страница 2 от 6, Страница 3 от 6');
    await userEvent.click(button('Напред'));
    await userEvent.click(button('Напред'));
    // The last one lies alone again.
    expect(shown()).toEqual(['/6m.webp']);
    await userEvent.click(button('Назад'));
    expect(shown()).toEqual(['/4m.webp', '/5m.webp']);
    await userEvent.click(button('Две страници'));
    expect(shown()).toHaveLength(1);
  });

  it('shows what is written instead of the picture', async () => {
    render(<Book from={2} />);
    await userEvent.click(button('Текст'));
    expect(screen.getByText('Написаното на 2')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Отблизо' })).toBeNull();
    await userEvent.click(button('Напред'));
    expect(screen.getByText('Написаното на 3')).toBeTruthy();
    await userEvent.click(button('Текст'));
    expect(shown()).toEqual(['/3m.webp']);
  });

  it('says that it was closed, and begins from afar the next time', async () => {
    const onTurn = vi.fn();
    render(<Book onTurn={onTurn} />);
    await userEvent.click(button('Отблизо'));
    await userEvent.click(button('Затвори'));
    expect(onTurn).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has nothing to turn for a single picture', () => {
    render(
      <Reader
        title="Къщата"
        count={1}
        at={1}
        onTurn={vi.fn()}
        pageAt={() => ({ name: 'Къщата', ratio: 1.5 })}
        picture={() => <img src="/1.webp" alt="Къща" />}
        words={WORDS}
      />,
    );
    expect(screen.getAllByRole('button').map(({ textContent }) => textContent)).toEqual([
      'Отблизо',
      '',
    ]);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
