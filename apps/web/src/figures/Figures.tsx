'use client';

import type { Figures as Found } from '@rodnapamet/contracts';
import { FIGURES } from '@rodnapamet/domain';
import { Alert, Facts, Fold, Lead, TextButton } from '@rodnapamet/ui';
import { useEffect, useState } from 'react';
import { ask } from '../forms/ask.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { COUNTED } from './words.ts';

/** What we have hidden, answered and removed in each year, the last one open and the others folded. */
export function Figures({ from, language }: { readonly from: string; readonly language: Locale }) {
  const texts = COUNTED[language];
  const [time, setTime] = useState(1);
  const [found, setFound] = useState<{ time: number; years?: Found['years'] }>();
  useEffect(() => {
    void ask('GET', from).then((answer) => {
      setFound({ time, ...(answer.outcome === 'done' && (answer.body as Found)) });
    });
  }, [from, time]);

  if (found?.time !== time) return <Alert>{texts.loading}</Alert>;
  if (!found.years) {
    return (
      <>
        <Alert tone="error">{texts.failed}</Alert>
        <TextButton
          onClick={() => {
            setTime(time + 1);
          }}
        >
          {texts.again}
        </TextButton>
      </>
    );
  }
  const years = found.years.map(({ year, figures }) => ({
    title: filled(texts.year, { year }),
    facts: FIGURES.map((name) => ({ name: texts.names[name], value: figures[name] ?? 0 })),
  }));
  const [last, ...others] = years;
  if (!last) return <Lead>{texts.none}</Lead>;
  return (
    <>
      <h3>{last.title}</h3>
      <Facts facts={last.facts} />
      {others.map(({ title, facts }) => (
        <Fold key={title} title={title}>
          <Facts facts={facts} />
        </Fold>
      ))}
    </>
  );
}
