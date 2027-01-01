'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import type { ComponentProps } from 'react';
import { withDay } from '../../accounts/day.ts';
import { NotThere } from '../../accounts/own.tsx';
import type { Locale } from '../../i18n/locales.ts';
import { useLater } from '../use-later.ts';

const words = () => import('./words.ts');

/** Why our team has sent something back. Few items are, so the words for it come only with them. */
export function Returned({
  decision,
  home,
  missing,
  language,
}: Pick<OwnItemPage, 'decision'> & {
  readonly home: string;
  readonly missing: ComponentProps<typeof NotThere>['texts'];
  readonly language: Locale;
}) {
  const isReturned = decision?.outcome === 'sent_back';
  const { part, again } = useLater(words, isReturned);
  if (!isReturned) return null;
  if (typeof part === 'string') {
    return <NotThere {...{ reason: part, home, onAgain: again, texts: missing }}>{null}</NotThere>;
  }
  const texts = part.RETURNED[language];
  return (
    <section>
      <Alert>{withDay(texts.title, decision.decidedAt, language)}</Alert>
      <ul>
        {decision.reasons.map((reason) => (
          <li key={reason}>{texts.reasons[reason]}</li>
        ))}
      </ul>
      {decision.words !== null && (
        <p>
          {texts.words} {decision.words}
        </p>
      )}
      <p>{texts.about}</p>
    </section>
  );
}
