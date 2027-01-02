'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { type MissingText, NotThere, useOwn } from '../../accounts/own.tsx';
import { Done } from '../../forms/Done.tsx';
import { filled } from '../../forms/filled.ts';
import { useBehindHash, useWorks } from '../../forms/hooks.ts';
import type { Locale } from '../../i18n/routing.ts';
import type { Agreement } from '../questions/Asking.tsx';
import { Returned } from '../returned/Returned.tsx';
import { Remove, Sent, type SentTexts } from '../Sent.tsx';
import { useChecked } from '../use-checked.ts';
import type { Agreements } from './Agreeing.tsx';
import { partsOf } from './interview.ts';
import { RecordingQuestions, type RecordingTexts } from './RecordingQuestions.tsx';

interface Around {
  /** From the contracts, with "{id}" in them. */
  readonly paths: Readonly<
    Record<
      | 'open'
      | 'keep'
      | 'interview'
      | 'agree'
      | 'written'
      | 'program'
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
  readonly texts: RecordingTexts & {
    readonly sent: SentTexts & Readonly<Record<'removed', string>>;
  };
  /** How to record somebody, for whoever has not chosen a recording. */
  readonly guide: ReactNode;
  /** Sentences with a link to the list of the member's items. */
  readonly toChoose: ReactNode;
  readonly whenSent: ReactNode;
  readonly words: ComponentProps<typeof RecordingQuestions>['words'];
  /** To what people agree here, and where they take it back. */
  readonly consents: Agreements & {
    readonly lent: Omit<Agreement, 'path'>;
    readonly page: string;
  };
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

const NUMBER = /^[\da-f-]{36}$/u;

/** The page about one recording of a member. Which one it is, the address says behind its "#". */
export function Recording({ guide, ...around }: Around) {
  const id = useBehindHash();
  const works = useWorks();
  if (!works || !NUMBER.test(id)) return guide;
  return <Item key={id} id={id} {...around} />;
}

function Item({
  id,
  paths,
  home,
  texts,
  toChoose,
  whenSent,
  words,
  consents: { lent, ...consents },
  missing,
  language,
}: Omit<Around, 'guide'> & { readonly id: string }) {
  const path = paths.open.replace('{id}', id);
  const { own, setOwn, refresh } = useOwn<OwnItemPage>(path);
  const look = useChecked(path, own, setOwn);
  const [isRemoved, setIsRemoved] = useState(false);
  if (isRemoved) return <Done>{texts.sent.removed}</Done>;
  if (typeof own === 'string') {
    return <NotThere {...{ reason: own, home, onAgain: refresh, texts: missing }}>{null}</NotThere>;
  }
  if (!own.interview) return <p>{toChoose}</p>;
  const of = (one: string) => one.replace('{id}', id);
  const nameOf = (number: number) => filled(texts.part, { number });
  return (
    <>
      {own.state === 'draft' && (
        <Returned {...{ decision: own.decision, home, missing, language }} />
      )}
      {own.state === 'draft' ? (
        <RecordingQuestions
          key={own.changedAt}
          item={own}
          interview={own.interview}
          parts={partsOf(own, paths.view, nameOf)}
          paths={{
            ...{ keep: of(paths.keep), interview: of(paths.interview), agree: of(paths.agree) },
            ...{ written: of(paths.written), program: of(paths.program), send: of(paths.send) },
            ...{ removeFile: paths.removeFile, search: paths.search },
          }}
          agreements={{ ...consents, lent: { ...lent, path: paths.give } }}
          {...{ nameOf, texts, words, language }}
          onLook={() => void look()}
          onChanged={refresh}
        />
      ) : (
        <Sent
          {...{ item: own, language }}
          path={of(paths.takeBack)}
          texts={texts.sent}
          onChanged={refresh}
        >
          {whenSent}
        </Sent>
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
