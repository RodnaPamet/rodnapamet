'use client';

import type { RecoveryWish } from '@rodnapamet/contracts';
import { RECOVERY_DAYS, type RecoveryCheck } from '@rodnapamet/domain';
import { TextField } from '@rodnapamet/ui';
import { CheckField } from './CheckField.tsx';
import { TeamForm } from './TeamForm.tsx';
import { filled, type TeamTexts } from './texts.ts';
import { wishOf } from './wish.ts';

const FIELDS = ['contact', 'check'];

/** Begins to give a lost account back. Somebody else of our team has to agree. */
export function Recover({
  path,
  texts,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly texts: TeamTexts;
  readonly onDone: () => void;
  readonly onStale: () => void;
}) {
  const { recovery, checks } = texts;
  return (
    <>
      <p>{filled(recovery.how, { days: RECOVERY_DAYS })}</p>
      <TeamForm
        path={path}
        fields={FIELDS}
        read={read}
        wrongs={{ ...recovery.wrong, check: checks.choose }}
        texts={{ ...texts, ...recovery }}
        onDone={onDone}
        onStale={onStale}
      >
        {(wrong) => (
          <>
            <TextField
              label={recovery.contact}
              name="contact"
              autoComplete="off"
              required
              hint={recovery.contactHint}
              error={wrong['contact']}
            />
            <CheckField texts={checks} error={wrong['check']} />
          </>
        )}
      </TeamForm>
    </>
  );
}

function read(entries: FormData): RecoveryWish | readonly string[] {
  const contact = wishOf(entries.get('contact') as string);
  // The number of an account is no way into it.
  if (!contact || contact.by === 'id') return ['contact'];
  return { ...contact, check: entries.get('check') as RecoveryCheck };
}
