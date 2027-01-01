'use client';

import {
  LONGEST_HOLDER,
  LONGEST_NOTE,
  ORIGINAL_HOLDERS,
  RIGHTS,
  type OriginalHolder,
  type Rights as Right,
} from '@rodnapamet/domain';
import { Choices, TextArea, TextField } from '@rodnapamet/ui';
import { useState } from 'react';
import { Step, type Question } from './Step.tsx';
import { textIn } from './text-in.ts';

type Field = 'holder' | 'institution' | 'source' | 'rights' | 'rightsNote';

export type RightsTexts = Readonly<
  Record<
    'title' | 'holder' | 'institution' | 'source' | 'sourceHint' | 'rights' | 'note' | 'noteHint',
    string
  >
> & {
  /** What we say first to whoever has something written. */
  readonly about?: string;
  readonly holders: Readonly<Record<OriginalHolder, string>>;
  readonly choices: Readonly<Record<Right, string>>;
  readonly wrong: Readonly<Record<Field, string>>;
};

const FIELDS: readonly Field[] = ['holder', 'institution', 'source', 'rights', 'rightsNote'];

/** With these somebody else has a say, so we have to know who. */
const NAMED: readonly (string | null)[] = ['expired', 'permission'] satisfies Right[];

/** Who has the original, and who made it. */
export function Rights({ texts, ...question }: Question & { readonly texts: RightsTexts }) {
  const { draft } = question;
  const [now, setNow] = useState<{ holder: string | null; rights: string | null }>(draft);
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      onChange={(entries) => {
        setNow({ holder: textIn(entries, 'holder'), rights: textIn(entries, 'rights') });
      }}
      read={(entries) => ({
        holder: textIn(entries, 'holder') as OriginalHolder | null,
        institution: textIn(entries, 'institution'),
        source: textIn(entries, 'source'),
        rights: textIn(entries, 'rights') as Right | null,
        rightsNote: textIn(entries, 'rightsNote'),
      })}
    >
      {(wrong) => (
        <>
          {texts.about && <p>{texts.about}</p>}
          <Choices
            question={texts.holder}
            name="holder"
            options={ORIGINAL_HOLDERS.map((value) => ({ value, text: texts.holders[value] }))}
            chosen={draft.holder ? [draft.holder] : []}
          />
          {now.holder === 'institution' && (
            <TextField
              label={texts.institution}
              name="institution"
              required
              maxLength={LONGEST_HOLDER}
              defaultValue={draft.institution ?? ''}
              error={wrong['institution']}
            />
          )}
          <TextField
            label={texts.source}
            hint={texts.sourceHint}
            name="source"
            maxLength={LONGEST_NOTE}
            defaultValue={draft.source ?? ''}
            error={wrong['source']}
          />
          <Choices
            question={texts.rights}
            name="rights"
            options={RIGHTS.map((value) => ({ value, text: texts.choices[value] }))}
            chosen={draft.rights ? [draft.rights] : []}
          />
          {NAMED.includes(now.rights) && (
            <TextArea
              label={texts.note}
              hint={texts.noteHint}
              name="rightsNote"
              rows={3}
              required
              maxLength={LONGEST_NOTE}
              defaultValue={draft.rightsNote ?? ''}
              error={wrong['rightsNote']}
            />
          )}
        </>
      )}
    </Step>
  );
}
