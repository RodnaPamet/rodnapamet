'use client';

import { useCallback, useRef, useState } from 'react';
import { ask } from '../../forms/ask.ts';
import { useUnsent } from '../../texts/use-unsent.ts';
import type { Keep } from '../questions/Step.tsx';
import { speechKeeperOf, type Spoken } from './speech.ts';

/**
 * What a contributor writes down of their recording. It stays here while they go from one question to another, and the
 * browser asks before it is lost. "program": where a program is told to begin or to stop, if we have one.
 */
export function useSpeech({
  path,
  program,
  written,
}: {
  readonly path: string;
  readonly program: string | undefined;
  readonly written: readonly string[];
}) {
  const [spoken, setSpoken] = useState<Spoken>({});
  /** The files of which the server has something, as far as we know. */
  const [there, setThere] = useState(written);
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

  const learn = useCallback((file: string, isThere: boolean) => {
    setThere((last) => [...last.filter((one) => one !== file), ...(isThere ? [file] : [])]);
  }, []);

  return {
    spoken,
    keep,
    hasProgram: program !== undefined,
    /** Says whether that was done. What has been typed in the file before counts first, also if it is nothing any more. */
    tellProgram: async (method: 'POST' | 'DELETE', file: string): Promise<boolean> => {
      if (program === undefined) return false;
      const text = typed.current.get(file);
      if (text !== undefined && unkept.current.has(file)) await keep({ [file]: text });
      const { outcome } = await ask(method, program.replace('{file}', file));
      if (outcome !== 'done') return false;
      typed.current.delete(file);
      setSpoken((last) => Object.fromEntries(Object.entries(last).filter(([one]) => one !== file)));
      return true;
    },
    /** What is written down of a file. Nothing if we have to ask the server for that. */
    known: (file: string): string | undefined =>
      spoken[file] ?? (program !== undefined || there.includes(file) ? undefined : ''),
    /** The server has told whether there is something of a file. */
    learn,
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
    has: (file: string) => (spoken[file] ?? (there.includes(file) ? ' ' : '')) !== '',
  };
}

export type Speech = ReturnType<typeof useSpeech>;
