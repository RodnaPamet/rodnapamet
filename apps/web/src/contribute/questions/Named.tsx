'use client';

import { Choices } from '@rodnapamet/ui';
import type { LivingTexts } from './Living.tsx';
import { Step, type Question } from './Step.tsx';
import { livingIn, yesOrNo } from './yes-or-no.ts';

const FIELDS = ['showsLiving'];

/**
 * Whether something written tells about somebody who may be alive. We read it then before anybody else does. Nothing in
 * it is hidden, because words are not in one place as a face is.
 */
export function Named({ texts, ...question }: Question & { readonly texts: LivingTexts }) {
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      read={(entries) => ({ showsLiving: livingIn(entries), hidden: [] })}
    >
      {() => (
        <>
          <p>{texts.about}</p>
          <Choices question={texts.question} {...yesOrNo(texts, question.draft.showsLiving)} />
        </>
      )}
    </Step>
  );
}
