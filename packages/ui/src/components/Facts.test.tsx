// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Fold } from './Facts.tsx';

afterEach(cleanup);

it('says when somebody opens it, and not when they close it', async () => {
  const onOpen = vi.fn();
  render(
    <Fold title="Влизания" onOpen={onOpen}>
      Днес
    </Fold>,
  );
  const details = screen.getByRole<HTMLDetailsElement>('group');
  expect(onOpen).not.toHaveBeenCalled();

  fireEvent.click(screen.getByText('Влизания'));
  await vi.waitFor(() => {
    expect(onOpen).toHaveBeenCalledOnce();
  });

  const closed = vi.fn();
  details.addEventListener('toggle', closed);
  fireEvent.click(screen.getByText('Влизания'));
  await vi.waitFor(() => {
    expect(closed).toHaveBeenCalledOnce();
  });
  expect(onOpen).toHaveBeenCalledOnce();
});
