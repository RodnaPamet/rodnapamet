// @vitest-environment jsdom
import { act, render, renderHook, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useBehindHash, useFirstMistake } from './hooks.ts';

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

describe('what stands behind the # of the address', () => {
  /** What a browser does when somebody follows a link to a place on the same page. */
  const follow = async (hash: string) => {
    const changed = new Promise((resolve) => {
      window.addEventListener('hashchange', resolve, { once: true });
    });
    await act(async () => {
      location.hash = hash;
      await changed;
    });
  };

  it('changes with the address', async () => {
    history.replaceState(null, '', '#11');
    const { result } = renderHook(useBehindHash);
    expect(result.current).toBe('11');

    await follow('#12');

    expect(result.current).toBe('12');
  });

  it('stays when somebody goes past the menu', async () => {
    history.replaceState(null, '', '#11');
    const { result } = renderHook(useBehindHash);

    await follow('#content');

    expect(result.current).toBe('11');
    // Whoever opens the page once more shall find the same.
    expect(location.hash).toBe('#11');
  });
});
