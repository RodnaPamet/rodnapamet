'use client';

import type { Receipt } from '@rodnapamet/contracts';
import { Facts, Lead } from '@rodnapamet/ui';
import { useState } from 'react';
import { withDay } from '../../accounts/day.ts';
import { Done } from '../../forms/Done.tsx';
import type { Locale } from '../../i18n/locales.ts';
import { Lines } from '../../texts/Lines.tsx';
import { Objection } from './Objection.tsx';
import { ANSWERED } from './words.ts';

/** What we have answered to a report and what whoever sent it said to that, and what they can still do. */
export function Answers({
  receipt,
  to,
  token,
  language,
  onObjected,
}: {
  readonly receipt: Receipt;
  readonly to: string;
  readonly token: string;
  readonly language: Locale;
  /** Takes the receipt as it is with the objection. */
  readonly onObjected: (receipt: Receipt) => void;
}) {
  const texts = ANSWERED[language];
  const [isNew, setIsNew] = useState(false);
  const { answers, objection, canObjectUntil } = receipt;
  const [first, last] = answers.map(({ answeredAt, outcome, text }, place) => ({
    name: withDay(place === 0 ? texts.answer : texts.final, answeredAt, language),
    value: (
      <>
        <p>{texts.outcomes[outcome]}</p>
        <Lines of={text} />
      </>
    ),
  }));
  const said = objection && {
    name: withDay(texts.objection, objection.objectedAt, language),
    value: <Lines of={objection.text} />,
  };
  return (
    <>
      <Facts facts={[first, said, last].flatMap((fact) => fact ?? [])} />
      {last && <Lead>{texts.last}</Lead>}
      {said && !last && (isNew ? <Done>{texts.waits}</Done> : <Lead>{texts.waits}</Lead>)}
      {canObjectUntil && (
        <>
          <Lead>{withDay(texts.until, canObjectUntil, language)}</Lead>
          <Objection
            to={to}
            token={token}
            texts={texts.form}
            onDone={(body) => {
              setIsNew(true);
              onObjected(body);
            }}
          />
        </>
      )}
    </>
  );
}
