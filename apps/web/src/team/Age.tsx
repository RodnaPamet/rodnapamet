'use client';

import { BirthdayField, birthdayIn } from '@rodnapamet/ui';
import { ReasonField, reasonIn } from './ReasonField.tsx';
import { TeamForm } from './TeamForm.tsx';
import type { TeamTexts } from './texts.ts';

const FIELDS = ['bornOn', 'reason'];

/** Puts right an age that a member has typed wrong. Members can not do that themselves. */
export function Age({
  path,
  texts,
  birthday,
  language,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly texts: TeamTexts;
  readonly birthday: Parameters<typeof BirthdayField>[0]['texts'];
  readonly language: string;
  readonly onDone: () => void;
  readonly onStale: () => void;
}) {
  const { age, opening } = texts;
  return (
    <TeamForm
      path={path}
      fields={FIELDS}
      read={(entries) => {
        const reason = reasonIn(entries);
        return reason === undefined
          ? ['reason']
          : { bornOn: birthdayIn(entries, 'bornOn'), reason };
      }}
      wrongs={{ bornOn: age.wrong, reason: opening.wrong.reason }}
      texts={{ ...texts, ...age }}
      onDone={onDone}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <BirthdayField
            name="bornOn"
            language={language}
            texts={birthday}
            hint={age.hint}
            error={wrong['bornOn']}
          />
          <ReasonField texts={opening} wrong={wrong['reason']} />
        </>
      )}
    </TeamForm>
  );
}
