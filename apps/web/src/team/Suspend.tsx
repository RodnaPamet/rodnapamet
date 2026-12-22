'use client';

import {
  containsEgn,
  EXPLANATION_LENGTH,
  SUSPENSION_CAUSES,
  SUSPENSION_DAYS,
  SUSPENSION_GROUNDS,
} from '@rodnapamet/domain';
import { SelectField, TextArea, TextField } from '@rodnapamet/ui';
import { TeamForm } from './TeamForm.tsx';
import { filled, type RecordWords, type TeamTexts } from './texts.ts';

const FIELDS = ['ground', 'cause', 'explanation', 'days'];

/** Closes an account. What stands in it is what its member reads as our reasons. */
export function Suspend({
  path,
  texts,
  words,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly texts: TeamTexts;
  readonly words: RecordWords;
  readonly onDone: () => void;
  readonly onStale: () => void;
}) {
  const { suspend } = texts;
  const most = { count: SUSPENSION_DAYS.max };
  return (
    <TeamForm
      path={path}
      fields={FIELDS}
      read={read}
      wrongs={{ ...suspend.wrong, days: filled(suspend.wrong.days, most) }}
      texts={{ ...texts, ...suspend }}
      onDone={onDone}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <SelectField label={suspend.ground} name="ground" autoComplete="off">
            {SUSPENSION_GROUNDS.map((ground) => (
              <option key={ground} value={ground}>
                {words.grounds[ground]}
              </option>
            ))}
          </SelectField>
          <SelectField label={suspend.cause} name="cause" autoComplete="off">
            {SUSPENSION_CAUSES.map((cause) => (
              <option key={cause} value={cause}>
                {words.causes[cause]}
              </option>
            ))}
          </SelectField>
          <TextArea
            label={suspend.explanation}
            name="explanation"
            autoComplete="off"
            required
            rows={6}
            minLength={EXPLANATION_LENGTH.min}
            maxLength={EXPLANATION_LENGTH.max}
            hint={filled(suspend.explanationHint, { count: EXPLANATION_LENGTH.min })}
            error={wrong['explanation']}
          />
          <TextField
            label={suspend.days}
            name="days"
            autoComplete="off"
            inputMode="numeric"
            maxLength={4}
            hint={filled(suspend.daysHint, most)}
            error={wrong['days']}
          />
        </>
      )}
    </TeamForm>
  );
}

function read(entries: FormData): object | readonly string[] {
  const explanation = entries.get('explanation') as string;
  const written = (entries.get('days') as string).trim();
  const days = written === '' ? null : Number(written);
  const isFine =
    days === null ||
    (Number.isInteger(days) && days >= SUSPENSION_DAYS.min && days <= SUSPENSION_DAYS.max);
  const mistakes = [
    ...(containsEgn(explanation) ? ['explanation'] : []),
    ...(isFine ? [] : ['days']),
  ];
  if (mistakes.length > 0) return mistakes;
  return { ground: entries.get('ground'), cause: entries.get('cause'), explanation, days };
}
