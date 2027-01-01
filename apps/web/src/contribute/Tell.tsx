'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { WRITTEN } from '@rodnapamet/domain';
import { TextButton } from '@rodnapamet/ui';
import {
  useEffect,
  useState,
  type ComponentProps,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { NotThere, useOwn, type Missing, type MissingText } from '../accounts/own.tsx';
import { Sure } from '../accounts/Sure.tsx';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Picture } from './Picture.tsx';
import { spotOf } from './spot.ts';
import { picturesOf } from './pictures.ts';
import { Questions, type Agreements, type QuestionTexts } from './Questions.tsx';
import type { Agreement } from './questions/Asking.tsx';
import { useWords } from './use-words.ts';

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
      | 'open'
      | 'keep'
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
  return <Item key={id} id={id} {...around} />;
}

/** The first time that we ask whether a file is checked by now, in milliseconds. Each further time is twice as long. */
const SOON = 3000;
const SELDOM = 30_000;

/** Asks for the files of an item again while we check some of them, because that takes only moments. */
function useChecked(
  path: string,
  own: OwnItemPage | Missing,
  setOwn: Dispatch<SetStateAction<OwnItemPage | Missing>>,
) {
  const [times, setTimes] = useState(0);
  const waits = typeof own === 'object' && own.files.some(({ state }) => state === 'arrived');
  useEffect(() => {
    if (!waits) return undefined;
    const look = async () => {
      const answer = await ask('GET', path);
      if (answer.outcome === 'done') {
        const { files } = answer.body as OwnItemPage;
        // Nothing else of it, because somebody may be answering a question at this moment.
        setOwn((last) => (typeof last === 'object' ? { ...last, files } : last));
      }
      setTimes((last) => last + 1);
    };
    const timer = setTimeout(() => void look(), Math.min(SOON * 2 ** times, SELDOM));
    return () => {
      clearTimeout(timer);
    };
  }, [waits, times, path, setOwn]);
}

function Item({
  id,
  paths,
  home,
  texts: asked,
  whenSent,
  words,
  consents: { photo, lent, page },
  missing,
  language,
}: Omit<Around, 'toChoose'> & { readonly id: string }) {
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
  const of = (one: string) => one.replace('{id}', id);
  const pictures = picturesOf(own, paths.view, own.facts.title ?? texts.photo);
  return (
    <>
      {own.state === 'draft' ? (
        <Questions
          key={own.changedAt}
          item={own}
          pictures={pictures}
          paths={{
            ...{ keep: of(paths.keep), send: of(paths.send) },
            ...{ removeFile: paths.removeFile, search: paths.search },
          }}
          agreements={{
            page,
            photo: { ...photo, path: of(paths.agree) },
            lent: { ...lent, path: paths.give },
          }}
          {...{ texts, words, language }}
          onChanged={refresh}
        />
      ) : (
        <>
          {pictures.slice(0, 1).map(({ id: file, src, alt, hidden }) => (
            <Picture key={file} {...{ src, alt, marks: own.mentions.map(spotOf), veils: hidden }} />
          ))}
          <Sent of={of} paths={paths} texts={texts.sent} onChanged={refresh}>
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
