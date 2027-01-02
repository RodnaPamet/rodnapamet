'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import type { ComponentProps } from 'react';
import { withDay } from '../../accounts/day.ts';
import { NotThere } from '../../accounts/own.tsx';
import type { Locale } from '../../i18n/locales.ts';
import { useLater } from '../use-later.ts';

const words = () => import('./words.ts');

/**
 * What our team has done with something and why: hidden a part of it, or sent it back. Few items have that, so the
 * words for it come only with them.
 */
export function Returned({
  own: { state, decision, covered },
  home,
  missing,
  language,
}: {
  readonly own: Pick<OwnItemPage, 'state' | 'decision' | 'covered'>;
  readonly home: string;
  readonly missing: ComponentProps<typeof NotThere>['texts'];
  readonly language: Locale;
}) {
  // Once it is sent again there is nothing to mend any more.
  const returned = state === 'draft' && decision?.outcome === 'sent_back' ? decision : null;
  const { part, again } = useLater(words, returned !== null || covered !== null);
  if (!returned && !covered) return null;
  if (typeof part === 'string') {
    return <NotThere {...{ reason: part, home, onAgain: again, texts: missing }}>{null}</NotThere>;
  }
  const texts = part.RETURNED[language];
  return (
    <>
      {covered && (
        <section>
          <Alert>{withDay(texts.covered.title, covered.at, language)}</Alert>
          <ul>
            {covered.reasons.map((reason) => (
              <li key={reason}>{texts.covered.reasons[reason]}</li>
            ))}
          </ul>
          <p>{texts.covered.about}</p>
        </section>
      )}
      {returned && (
        <section>
          <Alert>{withDay(texts.title, returned.decidedAt, language)}</Alert>
          <ul>
            {returned.reasons.map((reason) => (
              <li key={reason}>{texts.reasons[reason]}</li>
            ))}
          </ul>
          {returned.words !== null && (
            <p>
              {texts.words} {returned.words}
            </p>
          )}
          <p>{texts.about}</p>
        </section>
      )}
    </>
  );
}
