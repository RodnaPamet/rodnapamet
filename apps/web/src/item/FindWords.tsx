'use client';

import type { PagesFound } from '@rodnapamet/contracts';
import { clockOf, LONGEST_SEARCH } from '@rodnapamet/domain';
import { FormColumn, RibbonButton, Rows, TextField } from '@rodnapamet/ui';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { filled } from '../forms/filled.ts';
import { takeFocus } from '../forms/focus.ts';
import { useBehindHash } from '../forms/hooks.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import { FIND } from './find.ts';
import { wayTo } from './moment.ts';

export type FindTexts = Readonly<
  Record<
    | 'label'
    | 'action'
    | 'missing'
    | 'found'
    | 'count'
    | 'page'
    | 'none'
    | 'readBy'
    | 'awaited'
    | 'loading'
    | 'notLoaded'
    | 'more',
    string
  >
>;

/**
 * Looks for words in a book that a program has read, or in what is said in a recording, and leads to the pages or to the
 * moments at which they stand.
 */
export function FindWords({
  address,
  language,
  words,
  again,
}: {
  /** Of the book or of the recording on our server. */
  readonly address: string;
  /** In which language it is written or spoken. */
  readonly language: string | undefined;
  readonly words: FindTexts;
  readonly again: string;
}) {
  const field = useRef<ComponentRef<'input'>>(null);
  const [typed, setTyped] = useState<string>();
  const isWanted = useBehindHash() === FIND;

  useEffect(() => {
    if (!isWanted) return;
    takeFocus(field.current);
    // If it stayed in the address, closing a page that was found would lead here again.
    history.replaceState(null, '', location.pathname + location.search);
  }, [isWanted]);

  return (
    <section id={FIND}>
      <FormColumn
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const next = field.current?.value.trim() ?? '';
          setTyped(next);
          if (next === '') takeFocus(field.current);
        }}
      >
        <TextField
          ref={field}
          label={words.label}
          error={typed === '' ? words.missing : undefined}
          maxLength={LONGEST_SEARCH}
          enterKeyHint="search"
          autoComplete="off"
        />
        <RibbonButton type="submit">{words.action}</RibbonButton>
      </FormColumn>
      {typed && (
        <Found
          key={typed}
          path={`${address}/search?typed=${encodeURIComponent(typed)}`}
          {...{ language, words, again }}
        />
      )}
    </section>
  );
}

/** The yellow of a browser does not belong on parchment. */
const MARK = { background: 'var(--rp-colour-paper-light)', color: 'inherit', fontWeight: 'bold' };

function Found({
  path,
  language,
  words,
  again,
}: {
  readonly path: string;
  readonly language: string | undefined;
  readonly words: FindTexts;
  readonly again: string;
}) {
  // Everybody may look, so nobody is ever asked who they are.
  const list = usePages<PagesFound>(path, () => undefined);
  const [first] = list.parts;

  return (
    <>
      {first && (
        <>
          <p role="status">
            {first.count > 0 ? filled(words.count, { count: first.count }) : words.none}
          </p>
          <p>{first.isAwaited ? words.awaited : words.readBy}</p>
          <Rows
            label={words.found}
            rows={list.parts
              .flatMap(({ pages }) => pages)
              .map(({ number, moment, extract }) => ({
                ...(moment
                  ? {
                      href: wayTo({ part: moment.part - 1, second: moment.second }),
                      name: filled(words.page, {
                        ...{ part: moment.part, time: clockOf(moment.second) },
                      }),
                    }
                  : { href: `#p${String(number)}`, name: filled(words.page, { at: number }) }),
                below: (
                  <span lang={language}>
                    {extract.map(({ text, isFound }, place) =>
                      isFound ? (
                        <mark key={place} style={MARK}>
                          {text}
                        </mark>
                      ) : (
                        text
                      ),
                    )}
                  </span>
                ),
              }))}
          />
        </>
      )}
      <Rest of={list} texts={words} again={again} />
    </>
  );
}
