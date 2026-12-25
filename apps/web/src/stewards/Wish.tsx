'use client';

import type { OpenedPlacePage, StewardWish } from '@rodnapamet/contracts';
import { containsEgn, SHOWN_NAME_LENGTH, STEWARD_WHY_LENGTH } from '@rodnapamet/domain';
import { TextArea, TextField } from '@rodnapamet/ui';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { filled } from '../forms/filled.ts';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';

export type WishTexts = TeamFormTexts &
  Readonly<
    Record<
      'heading' | 'why' | 'whyHint' | 'wrongWhy' | 'shownAs' | 'shownAsHint' | 'wrongShownAs',
      string
    >
  >;

const FIELDS = ['why', 'shownAs'];
const WHY = { count: STEWARD_WHY_LENGTH.min };
const NAME = { count: SHOWN_NAME_LENGTH.min };

/** What is written there, or the names of the fields that hold a mistake. */
function wishIn(entries: FormData): StewardWish | readonly string[] {
  // Both fields hold text.
  const why = (entries.get('why') as string).trim();
  const shownAs = (entries.get('shownAs') as string).trim();
  const wrong = Object.entries({ why, shownAs }).filter(([, text]) => containsEgn(text));
  if (wrong.length > 0) return wrong.map(([name]) => name);
  return { why, shownAs: shownAs === '' ? null : shownAs };
}

/** Asks to look after the archive of a place. */
export function Wish({
  paths,
  home,
  texts,
  missing,
  onSent,
  onStale,
}: {
  /** Of the API, with the settlement in them. */
  readonly paths: Readonly<Record<'open' | 'apply', string>>;
  readonly home: string;
  readonly texts: WishTexts;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly onSent: () => void;
  readonly onStale: () => void;
}) {
  const { own: page, refresh } = useOwn<OpenedPlacePage>(paths.open);
  if (typeof page === 'string') {
    return (
      <NotThere reason={page} home={home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  return (
    <section>
      <h2>{filled(texts.heading, { name: page.place.name })}</h2>
      <TeamForm
        path={paths.apply}
        fields={FIELDS}
        read={wishIn}
        wrongs={{ why: filled(texts.wrongWhy, WHY), shownAs: filled(texts.wrongShownAs, NAME) }}
        texts={texts}
        onDone={onSent}
        onStale={onStale}
      >
        {(wrong) => (
          <>
            <TextArea
              label={texts.why}
              name="why"
              required
              rows={5}
              minLength={STEWARD_WHY_LENGTH.min}
              maxLength={STEWARD_WHY_LENGTH.max}
              hint={filled(texts.whyHint, WHY)}
              error={wrong['why']}
            />
            <TextField
              label={texts.shownAs}
              name="shownAs"
              autoComplete="off"
              minLength={SHOWN_NAME_LENGTH.min}
              maxLength={SHOWN_NAME_LENGTH.max}
              hint={texts.shownAsHint}
              error={wrong['shownAs']}
            />
          </>
        )}
      </TeamForm>
    </section>
  );
}
