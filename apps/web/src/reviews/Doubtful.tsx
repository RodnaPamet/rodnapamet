'use client';

import type { OpenedReview } from '@rodnapamet/contracts';
import { Fold } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { ConfirmDeath } from '../team/confirming/ConfirmDeath.tsx';
import { CONFIRMING } from '../team/confirming/words.ts';

/** Everybody in the item of whom only the contributor says that they have died. Nobody else reads their names yet. */
export function Doubtful({
  review,
  path,
  language,
  onDone,
  onStale,
}: {
  readonly review: Pick<OpenedReview, 'mentions' | 'interview'>;
  readonly path: string;
  readonly language: Locale;
  readonly onDone: (words: string) => void;
  readonly onStale: () => void;
}) {
  const people = [...review.mentions, ...(review.interview?.speakers ?? []).map(({ who }) => who)];
  return people
    .filter(({ isDoubtful }) => isDoubtful)
    .map(({ id, name = '' }) => (
      <Fold key={id} title={filled(CONFIRMING[language].whose, { name })}>
        <ConfirmDeath path={path} id={id} language={language} onDone={onDone} onStale={onStale} />
      </Fold>
    ));
}
