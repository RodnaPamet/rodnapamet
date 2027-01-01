'use client';

import type { Receipt as Report } from '@rodnapamet/contracts';
import { Alert, Facts, Lead, TextButton } from '@rodnapamet/ui';
import { useEffect, useState } from 'react';
import { ask } from '../forms/ask.ts';
import { useLink, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/locales.ts';
import { Answers } from './answered/Answers.tsx';

type Fact = 'number' | 'sent' | 'kind' | 'item';
type Refused = 'gone' | 'tooMany' | 'failed';

export interface ReceiptTexts extends Readonly<
  Record<Fact | Refused | 'loading' | 'hidden' | 'visible' | 'waiting' | 'noLink' | 'again', string>
> {
  readonly kinds: Readonly<Record<Report['kind'], { readonly text: string }>>;
}

/** What has become of a report. The link is the only key to it, so it opens by itself and changes nothing. */
export function Receipt({
  to,
  objections,
  language,
  texts,
}: {
  readonly to: string;
  /** Where an objection to our answer goes. */
  readonly objections: string;
  readonly language: Locale;
  readonly texts: ReceiptTexts;
}) {
  const works = useWorks();
  const link = useLink();
  const [time, setTime] = useState(1);
  const [known, setKnown] = useState<{ link: string; time: number; is: Report | Refused }>();
  useEffect(() => {
    if (!link) return;
    void ask('POST', to, { token: link }).then((answer) => {
      const { outcome } = answer;
      const refused = outcome === 'gone' || outcome === 'tooMany' ? outcome : 'failed';
      setKnown({ link, time, is: 'body' in answer ? (answer.body as Report) : refused });
    });
  }, [to, link, time]);

  if (works && !link) return <Alert tone="error">{texts.noLink}</Alert>;
  // An answer to an earlier question says nothing about this one.
  if (known?.link !== link || known.time !== time) return <Alert>{texts.loading}</Alert>;

  const { is } = known;
  if (typeof is === 'string') {
    return (
      <>
        <Alert tone="error">{texts[is]}</Alert>
        {is !== 'gone' && (
          <TextButton
            onClick={() => {
              setTime(time + 1);
            }}
          >
            {texts.again}
          </TextButton>
        )}
      </>
    );
  }
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'Europe/Sofia' });
  return (
    <>
      <Facts
        facts={[
          { name: texts.number, value: is.number },
          { name: texts.sent, value: day.format(new Date(is.sentAt)) },
          { name: texts.kind, value: texts.kinds[is.kind].text },
          { name: texts.item, value: is.isHidden ? texts.hidden : texts.visible },
        ]}
      />
      {is.answers.length > 0 ? (
        <Answers
          receipt={is}
          to={objections}
          token={link}
          language={language}
          onObjected={(body) => {
            setKnown({ link, time, is: body });
          }}
        />
      ) : (
        <Lead>{texts.waiting}</Lead>
      )}
    </>
  );
}
