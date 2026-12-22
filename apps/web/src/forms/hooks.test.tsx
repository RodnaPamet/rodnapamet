// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { useFirstMistake } from './hooks.ts';

const ORDER = ['name', 'village'] as const;

it('brings somebody to the first mistake together with its explanation', async () => {
  let refuse: () => void = () => undefined;
  function Form() {
    const [wrong, setWrong] = useState<{ village?: string }>({});
    refuse = () => {
      setWrong({ village: 'Няма такова село' });
    };
    const form = useFirstMistake(ORDER, wrong);
    return (
      <form ref={form}>
        <input name="name" />
        <input name="village" />
        <p>{wrong.village}</p>
      </form>
    );
  }
  render(<Form />);
  const focused = new Promise((resolve) => {
    new MutationObserver(() => {
      resolve(document.activeElement?.getAttribute('name'));
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  });
  // An answer comes by itself, when nobody has pressed anything.
  setTimeout(() => {
    refuse();
  });
  await screen.findByText('Няма такова село');

  expect(await focused).toBe('village');
});
