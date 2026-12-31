'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { TextButton } from '@rodnapamet/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { Sure } from '../accounts/Sure.tsx';
import { Done } from '../forms/Done.tsx';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Questions, type QuestionTexts } from './Questions.tsx';
import css from './Tell.module.css';

export interface TellTexts extends QuestionTexts {
  /** What a photograph is called that has no title yet. */
  readonly photo: string;
  readonly sent: Readonly<
    Record<'title' | 'back' | 'backHow' | 'remove' | 'removeSure' | 'removed' | 'failed', string>
  >;
}

interface Around {
  /** From the contracts, with "{id}" in them. */
  readonly paths: Readonly<
    Record<
      'open' | 'keep' | 'send' | 'takeBack' | 'remove' | 'removeFile' | 'search' | 'view',
      string
    >
  >;
  readonly home: string;
  readonly texts: TellTexts;
  /** Sentences with a link to the list of the member's items. */
  readonly toChoose: ReactNode;
  readonly whenSent: ReactNode;
  readonly words: ComponentProps<typeof Questions>['words'];
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

const NUMBER = /^[\da-f-]{36}$/u;

/** The page about one item of a member. Which one it is, the address says behind its "#". */
export function Tell({ toChoose, ...around }: Around) {
  const id = useBehindHash();
  const works = useWorks();
  if (works && !NUMBER.test(id)) return <p>{toChoose}</p>;
  return <Item key={id} id={id} {...around} />;
}

function Item({
  id,
  paths,
  home,
  texts,
  whenSent,
  words,
  missing,
  language,
}: Omit<Around, 'toChoose'> & { readonly id: string }) {
  const { own, refresh } = useOwn<OwnItemPage>(paths.open.replace('{id}', id));
  const [isRemoved, setIsRemoved] = useState(false);
  if (isRemoved) return <Done>{texts.sent.removed}</Done>;
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  const of = (path: string) => path.replace('{id}', id);
  const seen = own.files.find(({ views }) => views.includes('small'));
  return (
    <>
      {seen && (
        // eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already, and only the browser of the member may ask for them.
        <img
          className={css['photo']}
          src={paths.view
            .replace('{id}', seen.id)
            .replace('{name}', seen.views.includes('medium') ? 'medium' : 'small')}
          alt={own.facts.title ?? texts.photo}
        />
      )}
      {own.state === 'draft' ? (
        <Questions
          key={own.changedAt}
          item={own}
          paths={{
            ...{ keep: of(paths.keep), send: of(paths.send) },
            ...{ removeFile: paths.removeFile, search: paths.search },
          }}
          {...{ texts, words, language }}
          onChanged={refresh}
        />
      ) : (
        <Sent of={of} paths={paths} texts={texts.sent} onChanged={refresh}>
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

function Sent({
  of,
  paths,
  texts,
  onChanged,
  children,
}: {
  readonly of: (path: string) => string;
  readonly paths: Pick<Around['paths'], 'takeBack'>;
  readonly texts: TellTexts['sent'];
  readonly onChanged: () => void;
  readonly children: ReactNode;
}) {
  return (
    <>
      <h2>{texts.title}</h2>
      <p>{children}</p>
      <Sure
        method="POST"
        path={of(paths.takeBack)}
        how={texts.backHow}
        button={texts.back}
        failed={texts.failed}
        onDone={onChanged}
        onStale={onChanged}
      />
    </>
  );
}

function Remove({
  path,
  texts,
  onRemoved,
  onStale,
}: {
  readonly path: string;
  readonly texts: TellTexts['sent'];
  readonly onRemoved: () => void;
  readonly onStale: () => void;
}) {
  const [isAsked, setIsAsked] = useState(false);
  if (!isAsked) {
    return (
      <TextButton
        onClick={() => {
          setIsAsked(true);
        }}
      >
        {texts.remove}
      </TextButton>
    );
  }
  return (
    <Sure
      method="DELETE"
      path={path}
      how={texts.removeSure}
      button={texts.remove}
      failed={texts.failed}
      onDone={onRemoved}
      onStale={onStale}
    />
  );
}
