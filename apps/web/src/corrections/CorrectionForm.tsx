'use client';

import type { OpenedPlacePage } from '@rodnapamet/contracts';
import { FACT_SOURCE_LENGTH, HISTORY_LENGTH, kindsOfNames, writePoint } from '@rodnapamet/domain';
import { Alert, TextArea, TextField } from '@rodnapamet/ui';
import { useState } from 'react';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';
import { NameRows, type NameRowsTexts } from './NameRows.tsx';
import { FIELDS, fieldMeant, fieldOf, fieldsOf, readWish, type Row } from './wish.ts';
import type { NameWords } from './words.ts';

export interface CorrectionFormTexts extends TeamFormTexts {
  readonly names: NameRowsTexts & { readonly title: string };
  readonly ours: string;
  readonly history: Readonly<Record<'title' | 'text' | 'textHint' | 'from' | 'fromHint', string>>;
  readonly point: Readonly<Record<'title' | 'point' | 'hint', string>>;
  readonly source: Readonly<Record<'title' | 'source' | 'hint', string>>;
  readonly wrong: Readonly<
    Record<'name' | 'since' | 'until' | Exclude<keyof typeof FIELDS, 'names'> | 'names', string>
  >;
}

/** What the page of a place says, to be changed by whoever knows better. */
export function CorrectionForm({
  path,
  page,
  texts,
  words,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly page: OpenedPlacePage;
  readonly texts: CorrectionFormTexts;
  readonly words: NameWords;
  readonly onDone: () => void;
  readonly onStale: () => void;
}) {
  const { facts, language } = page;
  const [rows, setRows] = useState<readonly Row[]>(() =>
    facts.names.map((was, key) => ({ key, was, state: 'kept' })),
  );
  const wrongs = Object.fromEntries([
    ...Object.entries(FIELDS).map(([part, field]) => [
      field,
      texts.wrong[part as keyof typeof FIELDS],
    ]),
    ...rows.flatMap((row) =>
      (['name', 'since', 'until'] as const).map((field) => [
        fieldOf(field, row),
        texts.wrong[field],
      ]),
    ),
  ]) as Record<string, string>;

  return (
    <TeamForm
      path={path}
      fields={fieldsOf(rows)}
      meant={(name) => fieldMeant(name, rows)}
      read={(entries) => readWish(entries, { page, rows, year: new Date().getFullYear() })}
      wrongs={wrongs}
      texts={texts}
      onDone={onDone}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          {language !== null && (
            <TextField
              label={texts.ours}
              name={FIELDS.ours}
              defaultValue={facts.ours ?? ''}
              maxLength={100}
              autoComplete="off"
              error={wrong[FIELDS.ours]}
            />
          )}
          <h2>{texts.names.title}</h2>
          <NameRows
            rows={rows}
            onRows={setRows}
            choices={kindsOfNames(language)}
            texts={texts.names}
            words={words}
            wrong={wrong}
          />
          {wrong[FIELDS.names] && <Alert tone="error">{wrong[FIELDS.names]}</Alert>}
          <h2>{texts.history.title}</h2>
          <TextArea
            label={texts.history.text}
            hint={texts.history.textHint}
            name={FIELDS.text}
            rows={8}
            maxLength={HISTORY_LENGTH.max}
            defaultValue={facts.history?.text}
            error={wrong[FIELDS.text]}
          />
          <TextField
            label={texts.history.from}
            hint={texts.history.fromHint}
            name={FIELDS.from}
            maxLength={FACT_SOURCE_LENGTH.max}
            autoComplete="off"
            defaultValue={facts.history?.source}
            error={wrong[FIELDS.from]}
          />
          <h2>{texts.point.title}</h2>
          <TextField
            label={texts.point.point}
            hint={texts.point.hint}
            name={FIELDS.point}
            maxLength={60}
            autoComplete="off"
            defaultValue={facts.point ? writePoint(facts.point) : ''}
            error={wrong[FIELDS.point]}
          />
          <h2>{texts.source.title}</h2>
          <TextField
            label={texts.source.source}
            hint={texts.source.hint}
            name={FIELDS.source}
            maxLength={FACT_SOURCE_LENGTH.max}
            autoComplete="off"
            error={wrong[FIELDS.source]}
          />
          {wrong[FIELDS.all] && <Alert tone="error">{wrong[FIELDS.all]}</Alert>}
        </>
      )}
    </TeamForm>
  );
}
