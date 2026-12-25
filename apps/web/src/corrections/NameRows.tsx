'use client';

import { MOST_OTHER_NAMES } from '@rodnapamet/domain';
import { SelectField, TextButton, TextField } from '@rodnapamet/ui';
import { useRef } from 'react';
import css from '../accounts/Devices.module.css';
import { choiceOf, fieldOf, type Row } from './wish.ts';
import { aboutName, whatInWords, type NameWords, type What } from './words.ts';

export interface NameRowsTexts {
  readonly none: string;
  readonly add: string;
  readonly change: string;
  readonly remove: string;
  readonly removed: string;
  readonly bringBack: string;
  readonly cancel: string;
  readonly name: string;
  readonly what: string;
  readonly since: string;
  readonly until: string;
  readonly yearHint: string;
}

/** Only what appears because somebody pressed a button may take the focus. */
const focus = (element: HTMLElement | null) => element?.focus();

/** The other names of a place: each can be changed, crossed out or added. */
export function NameRows({
  rows,
  onRows,
  choices,
  texts,
  words,
  wrong,
}: {
  readonly rows: readonly Row[];
  readonly onRows: (rows: readonly Row[]) => void;
  /** What a name can be at this place. */
  readonly choices: readonly What[];
  readonly texts: NameRowsTexts;
  readonly words: NameWords;
  readonly wrong: Readonly<Record<string, string | undefined>>;
}) {
  const add = useRef<HTMLButtonElement>(null);
  const put = (changed: Row) => {
    onRows(rows.map((row) => (row.key === changed.key ? changed : row)));
  };

  return (
    <>
      {rows.length === 0 && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {rows.map((row) => {
          const { key, was, state } = row;
          if (state !== 'open') {
            const isThere = state === 'kept';
            return (
              <li key={key}>
                <div>
                  <b lang={was.language}>{isThere ? was.name : <del>{was.name}</del>}</b>
                  <span>{isThere ? aboutName(was, words) : texts.removed}</span>
                </div>
                <div>
                  {isThere && (
                    <TextButton
                      ref={row.isClosed ? focus : null}
                      aria-label={`${texts.change}: ${was.name}`}
                      onClick={() => {
                        put({ key, was, state: 'open' });
                      }}
                    >
                      {texts.change}
                    </TextButton>
                  )}
                  <TextButton
                    key="other"
                    aria-label={`${isThere ? texts.remove : texts.bringBack}: ${was.name}`}
                    onClick={() => {
                      put({ key, was, state: isThere ? 'removed' : 'kept' });
                    }}
                  >
                    {isThere ? texts.remove : texts.bringBack}
                  </TextButton>
                </div>
              </li>
            );
          }
          return (
            <li key={key}>
              <div>
                <TextField
                  ref={focus}
                  label={texts.name}
                  name={fieldOf('name', row)}
                  defaultValue={was?.name}
                  maxLength={100}
                  autoComplete="off"
                  error={wrong[fieldOf('name', row)]}
                />
                <SelectField
                  label={texts.what}
                  name={fieldOf('what', row)}
                  defaultValue={was && choiceOf(was)}
                >
                  {choices.map((choice) => (
                    <option key={choiceOf(choice)} value={choiceOf(choice)}>
                      {whatInWords(choice, words)}
                    </option>
                  ))}
                </SelectField>
                {(['since', 'until'] as const).map((end) => (
                  <TextField
                    key={end}
                    label={texts[end]}
                    hint={texts.yearHint}
                    name={fieldOf(end, row)}
                    defaultValue={was?.[end] ?? ''}
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="off"
                    error={wrong[fieldOf(end, row)]}
                  />
                ))}
                <TextButton
                  onClick={() => {
                    if (was === undefined) {
                      onRows(rows.filter((each) => each !== row));
                      add.current?.focus();
                    } else {
                      put({ key, was, state: 'kept', isClosed: true });
                    }
                  }}
                >
                  {texts.cancel}
                </TextButton>
              </div>
            </li>
          );
        })}
      </ul>
      {rows.filter((row) => row.state !== 'removed').length < MOST_OTHER_NAMES && (
        <p>
          <TextButton
            ref={add}
            onClick={() => {
              const key = Math.max(0, ...rows.map((row) => row.key)) + 1;
              onRows([...rows, { key, was: undefined, state: 'open' }]);
            }}
          >
            {texts.add}
          </TextButton>
        </p>
      )}
    </>
  );
}
