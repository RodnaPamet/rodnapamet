'use client';

import type { AccountCopy } from '@rodnapamet/contracts';
import { dayInBulgaria } from '@rodnapamet/domain';
import { Alert, Facts, Fold, RibbonButton, RibbonLink } from '@rodnapamet/ui';
import { useState } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import type { Locale } from '../i18n/routing.ts';

export type CopyText =
  | 'copy'
  | 'copying'
  | 'copied'
  /** With {count} in the place of the number of entries. */
  | 'copyMore'
  | 'copyWithout'
  | 'save'
  | 'tooMany'
  | 'failed';

/** What the server answered, once to read and once as a file. */
interface Copied {
  readonly sections: AccountCopy['sections'];
  readonly file: string;
  readonly name: string;
}

function keep(copy: AccountCopy): Copied {
  const file = new Blob([JSON.stringify(copy, undefined, 2)], { type: 'application/json' });
  return {
    sections: copy.sections,
    // The browser forgets it together with the page.
    file: URL.createObjectURL(file),
    name: `rodnapamet-${dayInBulgaria(new Date(copy.madeAt))}.json`,
  };
}

/** Everything that we keep about a member, to read here and to take along. */
export function Copy({
  path,
  language,
  texts,
  onStale,
}: {
  readonly path: string;
  readonly language: Locale;
  readonly texts: Readonly<Record<CopyText, string>>;
  /** Called when the sign-in is no longer fresh, or over. */
  readonly onStale: () => void;
}) {
  const [state, setState] = useState<'ready' | 'sending' | 'tooMany' | 'failed'>('ready');
  const [copied, setCopied] = useState<Copied>();

  const make = async () => {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask('POST', path, { language });
    if (answer.outcome === 'done') {
      setCopied(keep(answer.body as AccountCopy));
    } else if (answer.outcome === 'notYou') {
      onStale();
      setState('ready');
    } else {
      setState(answer.outcome === 'tooMany' ? 'tooMany' : 'failed');
    }
  };

  if (!copied) {
    return (
      <>
        {(state === 'tooMany' || state === 'failed') && <Alert tone="error">{texts[state]}</Alert>}
        <RibbonButton onClick={() => void make()}>
          {state === 'sending' ? texts.copying : texts.copy}
        </RibbonButton>
      </>
    );
  }

  return (
    <>
      <Done>{texts.copied}</Done>
      <RibbonLink href={copied.file} download={copied.name}>
        {texts.save}
      </RibbonLink>
      {copied.sections.map(({ name, title, more, entries }) => (
        <Fold key={name} title={`${title} (${entries.length})`}>
          {more && <p>{texts.copyMore.replace('{count}', String(entries.length))}</p>}
          {entries.map((entry, place) => (
            // An entry has no name of its own, and the list never changes.
            <Facts
              key={place}
              facts={entry.map(({ title: fact, text }) => ({ name: fact, value: text }))}
            />
          ))}
        </Fold>
      ))}
      <p>{texts.copyWithout}</p>
    </>
  );
}
