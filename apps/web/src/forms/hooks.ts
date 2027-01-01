'use client';

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ComponentRef,
} from 'react';
import { behindHash } from './behind-hash.ts';

const never = () => () => undefined;

/** Whether the page can send already. Before that, a form would leave the page with what it holds. */
export function useWorks(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}

/** Brings whoever can not see the form to the first mistake, together with its explanation. */
export function useFirstMistake(
  order: readonly string[],
  wrong: Readonly<Record<string, string | undefined>>,
) {
  const form = useRef<ComponentRef<'form'>>(null);
  useLayoutEffect(() => {
    const first = order.find((field) => wrong[field]);
    const field = first && form.current?.elements.namedItem(first);
    if (field instanceof HTMLElement) field.focus();
  }, [order, wrong]);
  return form;
}

/** The same words sent again are the same request, in case only the answer was lost. */
export function useSameId(): (words: object) => string {
  const last = useRef({ id: '', written: '' });
  return useCallback((words) => {
    const written = JSON.stringify(words);
    if (last.current.written !== written) last.current = { id: crypto.randomUUID(), written };
    return last.current.id;
  }, []);
}

const LINK = /^[\w-]{64}$/u;

function whenItChanges(listener: () => void) {
  const look = ({ oldURL }: HashChangeEvent) => {
    behindHash(oldURL);
    listener();
  };
  behindHash();
  window.addEventListener('hashchange', look);
  return () => {
    window.removeEventListener('hashchange', look);
  };
}

/** What stands behind the # of the address, or nothing. Browsers send that part nowhere. */
export function useBehindHash(): string {
  return useSyncExternalStore(
    whenItChanges,
    () => location.hash.slice(1),
    () => '',
  );
}

/** What the link of a letter carries, or nothing. */
export function useLink(): string {
  const words = useBehindHash();
  return LINK.test(words) ? words : '';
}
