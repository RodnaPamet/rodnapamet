'use client';

import type { OpenedReview } from '@rodnapamet/contracts';
import { Alert, Fold, Lead, TextButton } from '@rodnapamet/ui';
import { withDay, withMoment } from '../accounts/day.ts';
import { NotThere, useOwn } from '../accounts/own.tsx';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { Open } from '../team/Open.tsx';
import { COVER } from './cover/words.ts';
import { Decision } from './Decision.tsx';
import { Heard } from './Heard.tsx';
import { Doubtful } from './Doubtful.tsx';
import { DOWN } from './down/words.ts';
import { Hidden } from './Hidden.tsx';
import { Seal } from './Seal.tsx';
import { Seen } from './Seen.tsx';
import type { ReviewPaths, ReviewTexts } from './texts.ts';
import { Told } from './Told.tsx';
/* After the others: the order decides about the order of the styles, and with another one all pages get two files. */
import { Cover } from './cover/Cover.tsx';

/** All of an item that one of us has taken, in the order in which one looks at it, and what becomes of it. */
export function Review({
  id,
  home,
  paths,
  language,
  texts,
  missing,
  onSaid,
  onClose,
}: {
  readonly id: string;
  readonly home: string;
  readonly paths: ReviewPaths;
  readonly language: Locale;
  readonly texts: ReviewTexts;
  readonly missing: Readonly<Record<'again' | 'notYou' | 'signIn', string>>;
  readonly onSaid: (words: string) => void;
  /** Back to the list, with what has happened. */
  readonly onClose: (words?: string) => void;
}) {
  const { own, setOwn, refresh } = useOwn<OpenedReview>(filled(paths.review, { id }));
  const back = (
    <p>
      <TextButton
        onClick={() => {
          onClose();
        }}
      >
        {texts.all}
      </TextButton>
    </p>
  );
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={home} onAgain={refresh} texts={{ ...missing, ...texts.review }}>
        {back}
      </NotThere>
    );
  }
  const onStale = () => {
    setOwn('notYou');
  };
  const onChanged = (words: string) => {
    refresh();
    onSaid(words);
  };
  const words = { ...texts, opening: texts.review.working };
  const taking = { path: paths.taking, id, texts: words, onStale };
  return (
    <>
      {back}
      <Lead strong>{own.facts.title ?? texts.untitled}</Lead>
      <p>{withMoment(texts.yours, own.until, language)}</p>
      <p>
        <Open
          {...taking}
          onOpened={(taken) => {
            setOwn({ ...own, ...(taken as Pick<OpenedReview, 'until'>) });
            onSaid(texts.review.kept);
          }}
        >
          {texts.review.longer}
        </Open>
      </p>
      <p>
        <Open
          {...taking}
          method="DELETE"
          onOpened={() => {
            onClose(texts.review.given);
          }}
        >
          {texts.review.give}
        </Open>
      </p>
      {own.hiddenAt !== null && (
        <Hidden since={own.hiddenAt} takedown={own.takedown} language={language} texts={texts} />
      )}
      <h2>{texts.review.why}</h2>
      {own.reasons.map((reason) => (
        <p key={reason}>{texts.reasons[reason]}</p>
      ))}
      {own.decisions.length > 0 && (
        <Fold title={texts.review.before}>
          {own.decisions.map(({ decidedAt, outcome, reasons, words }) => (
            <div key={decidedAt}>
              <p>
                <b>{withDay(texts.review.was[outcome], decidedAt, language)}</b>
              </p>
              {reasons.map((reason) => (
                <p key={reason}>{texts.returns[reason]}</p>
              ))}
              {words !== null && <p>{words}</p>}
            </div>
          ))}
        </Fold>
      )}
      {own.member !== null && (
        <p>
          <a href={`${paths.team}#${own.member}`} target="_blank">
            {texts.review.member}
          </a>
        </p>
      )}
      <Told review={own} language={language} texts={texts} />
      <Doubtful
        review={own}
        path={paths.death}
        language={language}
        onDone={onChanged}
        onStale={onStale}
      />
      {own.covered !== null && (
        <>
          <p>
            <b>{withDay(COVER[language].covered, own.covered.at, language)}</b>
          </p>
          {own.covered.reasons.map((reason) => (
            <p key={reason}>{texts.covers[reason]}</p>
          ))}
        </>
      )}
      {own.isInWork ? (
        <>
          <Alert>{COVER[language].working}</Alert>
          <TextButton onClick={refresh}>{COVER[language].again}</TextButton>
        </>
      ) : (
        <>
          {own.facts.kind === 'audio' ? (
            <Heard id={id} review={own} paths={paths} language={language} texts={texts} />
          ) : (
            <Seen id={id} review={own} paths={paths} texts={texts} />
          )}
          <Cover
            key={own.covered?.at}
            {...{ id, review: own, paths, language, texts, onStale }}
            onDone={onChanged}
          />
        </>
      )}
      <Decision
        id={id}
        paths={paths}
        review={own}
        language={language}
        texts={texts}
        onDone={onClose}
        onStale={onStale}
      />
      <Fold title={DOWN[language].seal.title}>
        <Seal
          path={paths.seal}
          item={id}
          language={language}
          texts={texts}
          onDone={onClose}
          onStale={onStale}
        />
      </Fold>
    </>
  );
}
