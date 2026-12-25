// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { accessibilityProblems } from '../testing/accessibility.ts';
import { type FoundOption, SearchField } from './SearchField.tsx';

const FOUND: FoundOption[] = [
  { id: '7', name: 'Изгрев', about: 'село, област Бургас' },
  { id: '8', name: 'Изгрев', about: 'село, област Варна' },
  { id: '9', name: 'Изгревци', about: 'село, област Русе' },
];
const picked = vi.fn();
const shown = vi.fn();

interface Given {
  options?: FoundOption[];
  disabled?: boolean;
  isWaiting?: boolean;
  name?: string;
  error?: string;
}

function Box({ options = FOUND, disabled, isWaiting = false, name, error }: Given) {
  const [typed, type] = useState('');
  return (
    <SearchField
      label="Село или град"
      hint="Можеш и на латиница."
      listLabel="Намерени места"
      disabled={disabled ?? false}
      isWaiting={isWaiting}
      maxLength={40}
      name={name}
      error={error}
      typed={typed}
      onType={type}
      options={typed === '' ? [] : options}
      status={typed === '' ? '' : `Намерени места: ${String(options.length)}`}
      onPick={picked}
    />
  );
}

const box = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Село или град' });
const press = (key: string) => fireEvent.keyDown(box(), { key });
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });
const items = () => screen.queryAllByRole('option');
/** What a screen reader says is chosen: what the box names, which must be the one marked item. */
const marked = () => {
  const [one, ...others] = items().filter((item) => item.ariaSelected === 'true');
  expect(others).toEqual([]);
  expect(box().getAttribute('aria-activedescendant')).toBe(one?.id ?? null);
  return one ? items().indexOf(one) : null;
};

beforeEach(() => {
  Element.prototype.scrollIntoView = shown;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('shows what was found and says how much', async () => {
  const { container } = render(<Box />);
  expect(box().ariaExpanded).toBe('false');
  expect(items()).toEqual([]);
  type('изгрев');
  expect(box().ariaExpanded).toBe('true');
  expect(screen.getByRole('listbox', { name: 'Намерени места' }).id).toBe(
    box().getAttribute('aria-controls'),
  );
  expect(items().map((item) => item.textContent)).toEqual([
    'Изгрев село, област Бургас',
    'Изгрев село, област Варна',
    'Изгревци село, област Русе',
  ]);
  expect(screen.getByRole('status').textContent).toBe('Намерени места: 3');
  press('ArrowDown');
  expect(await accessibilityProblems(container)).toEqual([]);
});

it('walks through the list with the arrows, round and round', () => {
  render(<Box />);
  type('изгрев');
  expect(marked()).toBe(null);
  const walked = ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp'];
  expect(
    walked.map((key) => {
      press(key);
      return marked();
    }),
  ).toEqual([0, 1, 2, 0, 2, 1]);
  expect(shown).toHaveBeenCalledTimes(6);
  type('изгре');
  expect(marked()).toBe(null);
  press('ArrowUp');
  expect(marked()).toBe(2);
});

it('takes what is marked, or else the first, and closes', () => {
  render(<Box />);
  type('изгрев');
  press('Enter');
  expect(picked).toHaveBeenLastCalledWith('7');
  expect(items()).toEqual([]);
  press('Enter');
  expect(picked).toHaveBeenCalledTimes(1);

  press('ArrowDown');
  press('ArrowDown');
  press('Enter');
  expect(picked).toHaveBeenLastCalledWith('8');
});

it('takes what is touched and keeps the focus in the box', () => {
  render(<Box />);
  type('изгрев');
  const third = screen.getByText('Изгревци');
  for (const event of [createEvent.pointerDown(third), createEvent.mouseDown(third)]) {
    fireEvent(third, event);
    expect(event.defaultPrevented).toBe(true);
  }
  fireEvent.click(third);
  expect(picked).toHaveBeenLastCalledWith('9');
  expect(items()).toEqual([]);
});

it('closes with Escape and when the box is left, and Escape then empties it', () => {
  render(<Box />);
  type('изгрев');
  press('Escape');
  expect(items()).toEqual([]);
  expect(box().value).toBe('изгрев');
  fireEvent.focus(box());
  expect(items()).toHaveLength(3);
  fireEvent.blur(box());
  expect(items()).toEqual([]);
  press('Escape');
  expect(box().value).toBe('');
});

it('leaves all other keys, and those of a word being put together, to the box', () => {
  render(<Box />);
  type('изгрев');
  expect(press('Home')).toBe(true);
  expect(press('ArrowDown')).toBe(false);
  expect(fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })).toBe(true);
  expect(picked).not.toHaveBeenCalled();
});

it('has nothing to walk through or to take when nothing was found', () => {
  render(<Box options={[]} />);
  type('щщщ');
  expect(box().ariaExpanded).toBe('false');
  for (const key of ['ArrowDown', 'ArrowUp', 'Enter']) press(key);
  expect(marked()).toBe(null);
  expect(picked).not.toHaveBeenCalled();
});

it('waits until the page works', () => {
  render(<Box disabled />);
  expect(box().disabled).toBe(true);
});

it('does not guess on Enter while the list still belongs to earlier letters', () => {
  render(<Box isWaiting />);
  expect(box().maxLength).toBe(40);
  type('изгрев');
  press('Enter');
  expect(picked).not.toHaveBeenCalled();
  expect(box().ariaExpanded).toBe('true');

  press('ArrowDown');
  press('ArrowDown');
  press('Enter');
  expect(picked.mock.calls).toEqual([['8']]);
});

it('says what is wrong in a form, where it goes by its name', async () => {
  const { container, rerender } = render(<Box name="near" />);
  const described = () =>
    (box().getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
  expect(box().name).toBe('near');
  expect(box().getAttribute('aria-invalid')).toBeNull();
  expect(described()).toEqual(['Можеш и на латиница.']);
  rerender(<Box name="near" error="Избери място от списъка." />);
  expect(box().getAttribute('aria-invalid')).toBe('true');
  expect(described()).toEqual(['Можеш и на латиница.', 'Избери място от списъка.']);
  expect(await accessibilityProblems(container)).toEqual([]);
});
