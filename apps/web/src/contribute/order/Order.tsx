'use client';

import { Alert, FormColumn, RibbonButton, TextField } from '@rodnapamet/ui';
import { useState } from 'react';
import { ask } from '../../forms/ask.ts';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/locales.ts';
import { ORDER } from './words.ts';

/** Moves the picture that somebody sees to another place among the pictures of a draft. */
export function Order({
  files,
  seen,
  path,
  language,
  onMoved,
  onStale,
}: {
  /** The checked files of the draft in their order, each of them one picture. */
  readonly files: readonly string[];
  /** Which one of them somebody sees. */
  readonly seen: number;
  readonly path: string;
  readonly language: Locale;
  /** "files" is their order now, and "to" where the picture is that was seen. */
  readonly onMoved: (files: readonly string[], to: number) => void;
  readonly onStale: () => void;
}) {
  const texts = ORDER[language];
  const [state, setState] = useState<
    'resting' | 'moving' | 'moved' | 'number' | 'first' | 'failed'
  >('resting');
  const count = files.length;
  const place = { number: seen + 1, count };

  async function move(wish: string) {
    const to = Number(wish) - 1;
    const file = files[seen];
    if (file === undefined || !(Number.isInteger(to) && to >= 0 && to < count)) {
      setState('number');
      return;
    }
    setState('moving');
    const next = files.toSpliced(seen, 1).toSpliced(to, 0, file);
    const answer = await ask('PUT', path, { files: next });
    if (answer.outcome === 'done') {
      setState('moved');
      onMoved(next, to);
      return;
    }
    const isFirst = answer.outcome === 'wrong' && answer.fields.includes('first');
    setState(isFirst ? 'first' : 'failed');
    if (!isFirst && ['wrong', 'notYou', 'gone', 'taken'].includes(answer.outcome)) onStale();
  }

  return (
    <FormColumn
      onSubmit={(event) => {
        event.preventDefault();
        if (state === 'moving') return;
        void move((new FormData(event.currentTarget).get('place') as string).trim());
      }}
    >
      <TextField
        label={texts.place}
        hint={filled(texts.now, place)}
        name="place"
        inputMode="numeric"
        maxLength={3}
        autoComplete="off"
        error={state === 'number' ? filled(texts.number, { count }) : undefined}
      />
      {state === 'moved' && <Alert>{filled(texts.moved, place)}</Alert>}
      {(state === 'first' || state === 'failed') && <Alert tone="error">{texts[state]}</Alert>}
      <RibbonButton type="submit" disabled={state === 'moving'}>
        {state === 'moving' ? texts.moving : texts.move}
      </RibbonButton>
    </FormColumn>
  );
}
