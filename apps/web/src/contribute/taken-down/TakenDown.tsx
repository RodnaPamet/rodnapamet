'use client';

import type { Takedowns } from '@rodnapamet/contracts';
import type { ComponentProps } from 'react';
import css from '../../accounts/Devices.module.css';
import { withDay } from '../../accounts/day.ts';
import { NotThere, useOwn } from '../../accounts/own.tsx';
import { OUR_EMAIL } from '../../contact/our-email.ts';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/locales.ts';
import { Lines } from '../../texts/Lines.tsx';
import { useLater } from '../use-later.ts';

const words = () => import('./words.ts');

/**
 * What our team has taken down or removed, with the reasons and what one can do about it. It is rare, so its words
 * come only when there is something.
 */
export function TakenDown({
  path,
  home,
  missing,
  language,
}: {
  readonly path: string;
  readonly home: string;
  readonly missing: ComponentProps<typeof NotThere>['texts'];
  readonly language: Locale;
}) {
  const { own, refresh } = useOwn<Takedowns>(path);
  const takedowns = typeof own === 'string' ? [] : own.takedowns;
  const { part, again } = useLater(words, takedowns.length > 0);
  if (own === 'notLoaded') {
    return (
      <NotThere reason={own} home={home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  // Mostly there is nothing, so nobody is told to wait. The list below says it when nobody is signed in any more.
  if (takedowns.length === 0) return null;
  if (typeof part === 'string') {
    return (
      <NotThere reason={part} home={home} onAgain={again} texts={missing}>
        {null}
      </NotThere>
    );
  }
  const texts = part.TAKEN_DOWN[language];
  return (
    <section>
      <h2>{texts.title}</h2>
      <ul className={css['devices']}>
        {takedowns.map(({ item, kind, title, sentAt, takenDownAt, removedAt, ...why }) => (
          <li key={item}>
            <div>
              <b>{title ?? texts.kinds[kind]}</b>
              <span>{withDay(texts.sent, sentAt, language)}</span>
              <span>
                {removedAt === null
                  ? withDay(texts.down, takenDownAt, language)
                  : withDay(texts.removed, removedAt, language)}
              </span>
              <span>{texts.grounds[why.ground]}</span>
              <span>{texts.causes[why.cause]}</span>
              <Lines of={why.explanation} />
            </div>
          </li>
        ))}
      </ul>
      <p>{filled(texts.objection, { email: OUR_EMAIL })}</p>
      {takedowns.some(({ removedAt }) => removedAt !== null) && <p>{texts.files}</p>}
    </section>
  );
}
