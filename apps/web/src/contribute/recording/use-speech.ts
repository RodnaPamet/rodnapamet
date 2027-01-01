'use client';

import { useRef, useState } from 'react';
import { useUnsent } from '../../texts/use-unsent.ts';
import type { Keep } from '../questions/Step.tsx';
import { speechKeeperOf, type Spoken } from './speech.ts';

/**
 * What a contributor writes down of their recording. It stays here while they go from one question to another, and the
 * browser asks before it is lost.
 */
export function useSpeech(path: string, written: readonly string[]) {
  const [spoken, setSpoken] = useState<Spoken>({});
  /** What stands in the fields, where somebody has typed. */
  const typed = useRef(new Map<string, string>());
  /** The files of which the server does not have that yet. */
  const unkept = useRef(new Set<string>());
  /** One after another, so that an older text never comes behind a newer one. */
  const last = useRef<ReturnType<Keep<Spoken>>>(Promise.resolve('kept'));
  const unsent = useUnsent('');

  const keep: Keep<Spoken> = (changes) => {
    last.current = last.current.then(() =>
      speechKeeperOf(path, (file, text) => {
        if (typed.current.get(file) === text) unkept.current.delete(file);
        if (unkept.current.size === 0) unsent.forget();
      })(changes),
    );
    return last.current;
  };

  return {
    spoken,
    keep,
    onType: (file: string, text: string) => {
      typed.current.set(file, text);
      unkept.current.add(file);
      unsent.remember();
    },
    /** What is still to be kept. */
    left: (): Spoken =>
      Object.fromEntries([...typed.current].filter(([file]) => unkept.current.has(file))),
    /** The fields go, and come back later with the same words. */
    leave: () => {
      setSpoken(Object.fromEntries(typed.current));
    },
    /** Whether something is written down of a file. */
    has: (file: string) => (spoken[file] ?? (written.includes(file) ? ' ' : '')) !== '',
  };
}

export type Speech = ReturnType<typeof useSpeech>;
