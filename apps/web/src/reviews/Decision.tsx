'use client';

import type { OpenedReview, ReviewDecision } from '@rodnapamet/contracts';
import { isExplained, RETURN_REASONS, RETURN_WORDS, type ReturnReason } from '@rodnapamet/domain';
import { Alert, Choices, TextArea } from '@rodnapamet/ui';
import { useState } from 'react';
import { withMoment } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { TeamForm } from '../team/TeamForm.tsx';
import { COVER } from './cover/words.ts';
import { DOWN } from './down/words.ts';
import { Remove } from './Remove.tsx';
import type { ReviewPaths, ReviewTexts } from './texts.ts';

/** Everybody can see it, or the contributor gets it back with the reasons, or it goes for good. */
export function Decision({
  id,
  paths,
  review: { checks, notBefore, takedown, hasLeft, isInWork },
  language,
  texts,
  onDone,
  onStale,
}: {
  readonly id: string;
  readonly paths: ReviewPaths;
  readonly review: Pick<OpenedReview, 'checks' | 'notBefore' | 'takedown' | 'hasLeft' | 'isInWork'>;
  readonly language: Locale;
  readonly texts: ReviewTexts;
  /** What has become of it, in words. */
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}) {
  const [now] = useState(() => Date.now());
  const { publish } = texts;
  const path = filled(paths.decision, { id });
  const isEarly = notBefore !== null && Date.parse(notBefore) > now;
  return (
    <>
      <h2>{publish.title}</h2>
      {isInWork && <p>{COVER[language].working}</p>}
      {isEarly && <Alert>{withMoment(publish.early, notBefore, language)}</Alert>}
      {!isInWork && !isEarly && (
        <TeamForm
          path={path}
          fields={['checked']}
          read={(entries) => {
            const checked = checks.filter((check) => entries.getAll('checked').includes(check));
            const wish: ReviewDecision = { decision: 'publish', checked };
            return checked.length === checks.length ? wish : ['checked'];
          }}
          wrongs={{ checked: publish.wrong }}
          texts={{ ...texts, ...publish }}
          onDone={() => {
            onDone(publish.done);
          }}
          onStale={onStale}
        >
          {(wrong) => (
            <>
              <Choices
                question={publish.about}
                name="checked"
                several
                options={checks.map((value) => ({ value, text: publish.checks[value] }))}
              />
              {wrong['checked'] && <Alert tone="error">{wrong['checked']}</Alert>}
            </>
          )}
        </TeamForm>
      )}
      {hasLeft ? (
        <>
          <h2>{DOWN[language].left.title}</h2>
          <p>{DOWN[language].left.about}</p>
        </>
      ) : (
        <SendBack {...{ path, texts, onDone, onStale }} />
      )}
      <Remove
        {...{ id, path, takedown, hasLeft, language, texts, onDone, onStale }}
        takingDown={paths.takedown}
      />
    </>
  );
}

/** The contributor gets it back, and hears what is missing. */
function SendBack({
  path,
  texts,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly texts: ReviewTexts;
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}) {
  const { sendBack } = texts;
  const lengths = { min: String(RETURN_WORDS.min), max: String(RETURN_WORDS.max) };
  return (
    <>
      <h2>{sendBack.title}</h2>
      <TeamForm
        path={path}
        fields={['reasons', 'words']}
        read={(entries) => {
          const words = (entries.get('words') as string).trim();
          const wish = {
            decision: 'send_back',
            reasons: entries.getAll('reasons') as ReturnReason[],
            words: words === '' ? null : words,
          } satisfies ReviewDecision;
          const isLong = words === '' || words.length >= RETURN_WORDS.min;
          const wrong = [
            ...(wish.reasons.length === 0 ? ['reasons'] : []),
            ...(isLong && isExplained(wish.reasons, wish.words) ? [] : ['words']),
          ];
          return wrong.length > 0 ? wrong : wish;
        }}
        wrongs={{ reasons: sendBack.wrongReasons, words: filled(sendBack.wrongWords, lengths) }}
        texts={{ ...texts, ...sendBack }}
        onDone={() => {
          onDone(sendBack.done);
        }}
        onStale={onStale}
      >
        {(wrong) => (
          <>
            <p>{sendBack.about}</p>
            <Choices
              question={sendBack.reasons}
              name="reasons"
              several
              options={RETURN_REASONS.map((value) => ({ value, text: texts.returns[value] }))}
            />
            {wrong['reasons'] && <Alert tone="error">{wrong['reasons']}</Alert>}
            <TextArea
              label={sendBack.words}
              name="words"
              rows={4}
              maxLength={RETURN_WORDS.max}
              hint={filled(sendBack.wordsHint, lengths)}
              error={wrong['words']}
            />
          </>
        )}
      </TeamForm>
    </>
  );
}
