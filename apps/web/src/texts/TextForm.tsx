'use client';

import type { OpenedText, TextAnswer, TextWish } from '@rodnapamet/contracts';
import { clockOf, MOST_READ, pageText, strayTimeIn } from '@rodnapamet/domain';
import { Choices, TextArea } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';
import { beginningOf, type PageWords, type SoundWords } from './words.ts';

export type TextFormTexts = TeamFormTexts & Readonly<Record<'wholeYes' | 'wholeHint', string>>;

const FIELDS = ['text'];
const WHOLE = 'whole';

/** What is written on a page or said in a recording, to be corrected by whoever reads or hears it better. */
export function TextForm({
  path,
  page: { version, text, own, isChecked, item, sound },
  texts,
  words,
  stray,
  onWrite,
  onDone,
  onStale,
}: {
  readonly path: string;
  readonly page: OpenedText;
  readonly texts: TextFormTexts;
  /** About this page. */
  readonly words: PageWords;
  readonly stray: SoundWords['stray'];
  /** Something stands there now that would be lost with the page. */
  readonly onWrite: () => void;
  readonly onDone: (state: TextAnswer['state']) => void;
  readonly onStale: () => void;
}) {
  /** What to say about a time that does not belong here. Everybody would read it as a part of what is said. */
  const aboutTimes = (written: string): string | undefined => {
    const kept = pageText(written);
    const line = sound && strayTimeIn(kept, sound);
    if (!line) return undefined;
    const [from, to] = [clockOf(sound.from), clockOf(sound.to)];
    return filled(stray, { line: beginningOf(kept, line), from, to });
  };
  return (
    <TeamForm
      path={path}
      fields={FIELDS}
      read={(entries) => {
        const written = entries.get('text') as string;
        if (aboutTimes(written) !== undefined) return FIELDS;
        return { version, text: written, isWhole: entries.has(WHOLE) } satisfies TextWish;
      }}
      wrongs={{ text: (written) => aboutTimes(written) ?? words.wrong }}
      texts={texts}
      onDone={(answer) => {
        onDone((answer as TextAnswer).state);
      }}
      onStale={onStale}
    >
      {(wrong) => (
        <>
          <TextArea
            label={words.text}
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
              question={words.whole}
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
