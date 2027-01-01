'use client';

import type { OpenedText, TextAnswer, TextWish } from '@rodnapamet/contracts';
import { MOST_READ } from '@rodnapamet/domain';
import { Choices, TextArea } from '@rodnapamet/ui';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';

export type TextFormTexts = TeamFormTexts &
  Readonly<Record<'text' | 'whole' | 'wholeYes' | 'wholeHint' | 'wrong', string>>;

const FIELDS = ['text'];
const WHOLE = 'whole';

/** What is written on a page, to be corrected by whoever reads it better than a program. */
export function TextForm({
  path,
  page: { version, text, own, isChecked, item },
  texts,
  onWrite,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly page: OpenedText;
  readonly texts: TextFormTexts;
  /** Something stands there now that would be lost with the page. */
  readonly onWrite: () => void;
  readonly onDone: (state: TextAnswer['state']) => void;
  readonly onStale: () => void;
}) {
  return (
    <TeamForm
      path={path}
      fields={FIELDS}
      read={(entries) =>
        ({
          ...{ version, text: entries.get('text') as string, isWhole: entries.has(WHOLE) },
        }) satisfies TextWish
      }
      wrongs={{ text: texts.wrong }}
      texts={texts}
      onDone={(answer) => {
        onDone((answer as TextAnswer).state);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <TextArea
            label={texts.text}
            name="text"
            lang={item.language ?? undefined}
            defaultValue={own?.text ?? text}
            maxLength={MOST_READ}
            // It would mark every word in the old spelling.
            spellCheck={false}
            autoComplete="off"
            error={wrong['text']}
            onChange={onWrite}
          />
          {/* Once somebody has compared all of it, it stays so. */}
          {!isChecked && (
            <Choices
              question={texts.whole}
              name={WHOLE}
              several
              options={[{ value: 'yes', text: texts.wholeYes, hint: texts.wholeHint }]}
            />
          )}
        </>
      )}
    </TeamForm>
  );
}
