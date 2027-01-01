'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { Alert, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import css from '../../accounts/Devices.module.css';
import { ask } from '../../forms/ask.ts';

type File = OwnItemPage['files'][number];

export interface SendTexts extends Readonly<
  Record<
    'title' | 'about' | 'missing' | 'change' | 'submit' | 'sending' | 'failed' | 'incomplete',
    string
  >
> {
  readonly files: string;
  readonly removeFile: string;
  readonly file: Readonly<Record<File['state'], string>>;
  readonly faults: Readonly<Record<NonNullable<File['fault']>, string>>;
}

/** One question with what has been answered to it. */
export interface Answered {
  readonly title: string;
  /** Null if nothing was answered. */
  readonly answer: string | null;
  /** The fields that the server names if something of it is missing. */
  readonly fields: readonly string[];
  readonly onChange: () => void;
}

/** All answers once more, the files, and the button that hands everything over. */
export function Send({
  answers,
  files,
  paths,
  texts,
  nameOf,
  onSent,
  onStale,
}: {
  readonly answers: readonly Answered[];
  readonly files: readonly File[];
  readonly paths: { readonly send: string; readonly removeFile: string };
  readonly texts: SendTexts;
  /** What the first file is called, the second one, and so on, if they have names. */
  readonly nameOf?: ((number: number) => string) | undefined;
  readonly onSent: () => void;
  readonly onStale: () => void;
}) {
  const [state, setState] = useState<'resting' | 'sending' | 'failed'>('resting');
  const [missing, setMissing] = useState<readonly string[]>([]);

  async function send() {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask('POST', paths.send);
    if (answer.outcome === 'done') {
      onSent();
      return;
    }
    setState(answer.outcome === 'wrong' ? 'resting' : 'failed');
    if (answer.outcome === 'wrong') setMissing(answer.fields);
    if (['notYou', 'gone', 'taken'].includes(answer.outcome)) onStale();
  }

  async function removeFile(id: string) {
    await ask('DELETE', paths.removeFile.replace('{id}', id));
    onStale();
  }

  return (
    <>
      <h2>{texts.title}</h2>
      <p>{texts.about}</p>
      <ul className={css['devices']}>
        {answers.map(({ title, answer, fields, onChange }) => {
          const isMissing = fields.some((field) => missing.includes(field));
          return (
            <li key={title}>
              <div>
                <b>{title}</b>
                <span>{answer ?? texts.missing}</span>
                {isMissing && <Alert tone="error">{texts.missing}</Alert>}
              </div>
              <TextButton onClick={onChange}>{`${texts.change}: ${title}`}</TextButton>
            </li>
          );
        })}
      </ul>
      <h3>{texts.files}</h3>
      <ul className={css['devices']}>
        {files.map(({ id, state: now, fault }, place) => (
          <li key={id}>
            <div>
              {nameOf && <b>{nameOf(place + 1)}</b>}
              <span>{fault ? `${texts.file[now]}: ${texts.faults[fault]}` : texts.file[now]}</span>
            </div>
            {(now === 'refused' || now === 'awaited') && (
              <TextButton onClick={() => void removeFile(id)}>{texts.removeFile}</TextButton>
            )}
          </li>
        ))}
      </ul>
      <RibbonButton onClick={() => void send()}>
        {state === 'sending' ? texts.sending : texts.submit}
      </RibbonButton>
      {missing.length > 0 && <Alert tone="error">{texts.incomplete}</Alert>}
      {state === 'failed' && <Alert tone="error">{texts.failed}</Alert>}
    </>
  );
}
