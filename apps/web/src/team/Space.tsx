'use client';

import type { FoundMember } from '@rodnapamet/contracts';
import { ALLOWANCES, SPACE, SPACE_DAYS } from '@rodnapamet/domain';
import { TextField } from '@rodnapamet/ui';
import { ReasonField, reasonIn } from './ReasonField.tsx';
import { TeamForm } from './TeamForm.tsx';
import { filled, type TeamTexts } from './texts.ts';

const FIELDS = ['gigabytes', 'days', 'reason'];

/** Says how much space a member has for files. It costs us money for years, so only an admin sees it. */
export function Space({
  path,
  now,
  texts,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly now: FoundMember['space'];
  readonly texts: TeamTexts;
  readonly onDone: (space: FoundMember['space']) => void;
  readonly onStale: () => void;
}) {
  const { space, opening } = texts;
  const limits = { least: SPACE.min, most: SPACE.max, usual: ALLOWANCES.gigabytes };
  const longest = { count: SPACE_DAYS.max };
  return (
    <TeamForm
      path={path}
      fields={FIELDS}
      read={read}
      wrongs={{
        gigabytes: filled(space.wrong.gigabytes, limits),
        days: filled(space.wrong.days, longest),
        reason: opening.wrong.reason,
      }}
      texts={{ ...texts, ...space }}
      onDone={(answer) => {
        onDone((answer as { readonly space: FoundMember['space'] }).space);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <TextField
            label={space.gigabytes}
            name="gigabytes"
            autoComplete="off"
            inputMode="numeric"
            required
            maxLength={4}
            defaultValue={now.gigabytes}
            hint={filled(space.hint, limits)}
            error={wrong['gigabytes']}
          />
          <TextField
            label={space.days}
            name="days"
            autoComplete="off"
            inputMode="numeric"
            maxLength={4}
            hint={filled(space.daysHint, longest)}
            error={wrong['days']}
          />
          <ReasonField texts={opening} wrong={wrong['reason']} />
        </>
      )}
    </TeamForm>
  );
}

function read(entries: FormData): object | readonly string[] {
  const gigabytes = wholeIn(entries, 'gigabytes', SPACE);
  const isForGood = (entries.get('days') as string).trim() === '';
  const days = isForGood ? null : wholeIn(entries, 'days', SPACE_DAYS);
  const reason = reasonIn(entries);
  const mistakes = [
    ...(gigabytes === undefined ? ['gigabytes'] : []),
    ...(days === undefined ? ['days'] : []),
    ...(reason === undefined ? ['reason'] : []),
  ];
  return mistakes.length > 0 ? mistakes : { gigabytes, days, reason };
}

/** A whole number that somebody has typed, unless it is none or out of bounds. */
function wholeIn(
  entries: FormData,
  name: string,
  { min, max }: { readonly min: number; readonly max: number },
): number | undefined {
  const number = Number(entries.get(name));
  return Number.isInteger(number) && number >= min && number <= max ? number : undefined;
}
