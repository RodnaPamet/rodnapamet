'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { WRITTEN } from '@rodnapamet/domain';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { NotThere, useOwn, type Missing, type MissingText } from '../accounts/own.tsx';
import { Done } from '../forms/Done.tsx';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Picture } from './Picture.tsx';
import { spotOf } from './spot.ts';
import { inOrder, picturesOf } from './pictures.ts';
import { Questions, type Agreements, type QuestionTexts } from './Questions.tsx';
import type { Agreement } from './questions/Asking.tsx';
import { Returned } from './returned/Returned.tsx';
import { Remove, Sent, type SentTexts } from './Sent.tsx';
import { useChecked } from './use-checked.ts';
import { useWords } from './use-words.ts';

export interface TellTexts extends QuestionTexts {
  /** What a photograph is called that has no title yet. */
  readonly photo: string;
  readonly sent: SentTexts & Readonly<Record<'removed', string>>;
}

interface Around {
  /** From the contracts, with "{id}" in them. */
  readonly paths: Readonly<
    Record<
      | 'open'
      | 'keep'
      | 'order'
      | 'agree'
      | 'give'
      | 'send'
      | 'takeBack'
      | 'remove'
      | 'removeFile'
      | 'search'
      | 'view',
      string
    >
  >;
  readonly home: string;
  readonly texts: TellTexts;
  /** Sentences with a link to the list of the member's items. */
  readonly toChoose: ReactNode;
  readonly whenSent: ReactNode;
  readonly words: ComponentProps<typeof Questions>['words'];
  /** To what people agree here, and where they take it back. */
  readonly consents: Readonly<Record<'photo' | 'lent', Omit<Agreement, 'path'>>> &
    Pick<Agreements, 'page'>;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

const NUMBER = /^[\da-f-]{36}$/u;

/** The page about one item of a member. Which one it is, the address says behind its "#". */
export function Tell({ toChoose, ...around }: Around) {
  const id = useBehindHash();
  const works = useWorks();
  if (works && !NUMBER.test(id)) return <p>{toChoose}</p>;
  return <Item key={id} id={id} toChoose={toChoose} {...around} />;
}

function Item({
  id,
  paths,
  home,
  texts: asked,
  toChoose,
  whenSent,
  words,
  consents: { photo, lent, page },
  missing,
  language,
}: Around & { readonly id: string }) {
  const path = paths.open.replace('{id}', id);
  const { own, setOwn, refresh } = useOwn<OwnItemPage>(path);
  useChecked(path, own, setOwn);
  const isWritten = typeof own === 'object' && WRITTEN.includes(own.facts.kind);
  const { texts, again } = useWords(asked, isWritten, language);
  const [isRemoved, setIsRemoved] = useState(false);
  if (isRemoved) return <Done>{asked.sent.removed}</Done>;
  if (typeof own === 'string' || typeof texts === 'string') {
    const [reason, onAgain] = typeof own === 'string' ? [own, refresh] : [texts as Missing, again];
    return <NotThere {...{ reason, home, onAgain, texts: missing }}>{null}</NotThere>;
  }
  // A recording has a page of its own.
  if (own.interview) return <p>{toChoose}</p>;
  const of = (one: string) => one.replace('{id}', id);
  const pictures = picturesOf(own, paths.view, own.facts.title ?? texts.photo);
  return (
    <>
      {own.state === 'draft' && (
        <Returned {...{ decision: own.decision, home, missing, language }} />
      )}
      {own.state === 'draft' ? (
        <Questions
          key={own.changedAt}
          item={own}
          pictures={pictures}
          paths={{
            ...{ keep: of(paths.keep), send: of(paths.send), order: of(paths.order) },
            ...{ removeFile: paths.removeFile, search: paths.search },
          }}
          agreements={{
            page,
            photo: { ...photo, path: of(paths.agree) },
            lent: { ...lent, path: paths.give },
          }}
          {...{ texts, words, language }}
          onOrdered={(files) => {
            setOwn({ ...own, files: inOrder(own.files, files) });
          }}
          onChanged={refresh}
        />
      ) : (
        <>
          {pictures.slice(0, 1).map(({ id: file, src, alt, hidden }) => (
            <Picture key={file} {...{ src, alt, marks: own.mentions.map(spotOf), veils: hidden }} />
          ))}
          <Sent
            {...{ item: own, language }}
            path={of(paths.takeBack)}
            texts={texts.sent}
            onChanged={refresh}
          >
            {whenSent}
          </Sent>
        </>
      )}
      <Remove
        path={of(paths.remove)}
        texts={texts.sent}
        onRemoved={() => {
          setIsRemoved(true);
        }}
        onStale={refresh}
      />
    </>
  );
}
