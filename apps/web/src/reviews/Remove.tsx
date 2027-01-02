'use client';

import type { OpenedReview, ReviewDecision } from '@rodnapamet/contracts';
import { Alert, Choices, Fold } from '@rodnapamet/ui';
import type { Locale } from '../i18n/locales.ts';
import { TeamForm } from '../team/TeamForm.tsx';
import { DOWN } from './down/words.ts';
import { TakeDown } from './TakeDown.tsx';
import type { ReviewTexts } from './texts.ts';

/** Two of us are needed before something is gone for good: one writes the reasons, another one reads them. */
export function Remove({
  id,
  path,
  takingDown,
  takedown,
  hasLeft,
  language,
  texts,
  onDone,
  onStale,
}: {
  readonly id: string;
  readonly path: string;
  /** Where the reasons go. */
  readonly takingDown: string;
  readonly takedown: OpenedReview['takedown'];
  /** Nobody is left who could get the reasons. */
  readonly hasLeft: boolean;
  readonly language: Locale;
  readonly texts: ReviewTexts;
  /** What has become of it, in words. */
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}) {
  const { remove, takeDown } = DOWN[language];
  const wish: ReviewDecision = { decision: 'remove' };
  return (
    <>
      <h2>{remove.title}</h2>
      {takedown === null && <p>{remove.first}</p>}
      {takedown?.isYours === true && <p>{remove.own}</p>}
      {takedown?.isYours === false && (
        <TeamForm
          path={path}
          fields={['agreed']}
          read={(entries) => (entries.has('agreed') ? wish : ['agreed'])}
          wrongs={{ agreed: remove.wrong }}
          texts={{ ...texts, ...remove }}
          onDone={() => {
            onDone(remove.done);
          }}
          onStale={onStale}
        >
          {(wrong) => (
            <>
              <p>
                {remove.about} {!hasLeft && remove.told}
              </p>
              <Choices
                question={remove.question}
                name="agreed"
                several
                options={[{ value: 'yes', text: remove.agreed }]}
              />
              {wrong['agreed'] && <Alert tone="error">{wrong['agreed']}</Alert>}
            </>
          )}
        </TeamForm>
      )}
      <Fold title={takeDown.reasons.title}>
        <TakeDown
          path={takingDown}
          item={id}
          {...{ language, texts }}
          onDone={onDone}
          onStale={onStale}
        />
      </Fold>
    </>
  );
}
